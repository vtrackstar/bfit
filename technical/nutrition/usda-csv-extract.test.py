"""Synthetic ZIP fixtures only. No USDA archive or personal data."""
import importlib.util
import tempfile
import hashlib
from pathlib import Path
from zipfile import ZipFile
import unittest
import json
import subprocess
spec=importlib.util.spec_from_file_location("extractor",Path(__file__).with_name("usda-csv-extract.py"))
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)

class ExtractTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        self.archive=Path(self.tmp.name)/"sample.zip"
        self.food="fdc_id,data_type,description,publication_date\n1,sr_legacy_food,Sample food,2019-04-01\n2,sr_legacy_food,Other sample,2019-04-01\n"
        self.units="id,unit_name\n1008,KCAL\n1003,G\n1004,G\n1005,G\n"
        self.nutrients="id,fdc_id,nutrient_id,amount,loq,footnote,derivation_id\n1,1,1008,99,,,1\n2,1,1003,5,,,1\n3,1,1004,0,,,1\n4,1,1005,1,0.5,,1\n5,2,1008,100,,,1\n"
    def tearDown(self):self.tmp.cleanup()
    def build(self,extra=None):
        with ZipFile(self.archive,"w") as z:
            z.writestr("data/food.csv",self.food);z.writestr("data/nutrient.csv",self.units);z.writestr("data/food_nutrient.csv",self.nutrients)
            if extra:z.writestr(extra,"invalid")
        return {"sourceUrl":"https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_sr_legacy_food_csv_2018-04.zip","sha256":hashlib.sha256(self.archive.read_bytes()).hexdigest(),"releaseMonth":"2018-04","records":[{"fdcId":1,"description":"Sample food","state":"raw","energyNutrientId":1008}]}
    def test_select_and_preserve(self):
        result=m.extract(self.archive,self.build())
        self.assertFalse(result["releaseAdmission"]);self.assertEqual(len(result["rows"]),1)
        row=result["rows"][0];self.assertEqual(row["releaseDate"],"2018-04")
        vals={n["nutrientId"]:n["amount"] for n in row["nutrients"]}
        self.assertEqual(vals,{1003:5,1004:0,1005:None,1008:99})
        self.assertEqual(result["evidence"][2]["rawAmount"],"1")
    def test_end_to_end(self):
        root=Path(self.tmp.name)
        inp=root/"extracted.json";out=root/"staged.json"
        inp.write_text(json.dumps(m.extract(self.archive,self.build())),encoding="utf-8")
        cli=Path(__file__).with_name("usda-csv-stage.mjs")
        cmd=["node",str(cli),str(inp),str(out)]
        subprocess.run(cmd,check=True,capture_output=True,text=True)
        result=json.loads(out.read_text(encoding="utf-8"))
        self.assertFalse(result["releaseAdmission"])
        self.assertEqual(result["records"][0]["food"]["nutrients"]["kcal"],99)
        self.assertIsNone(result["records"][0]["food"]["nutrients"]["carbs_g"])
        original=out.read_bytes()
        self.assertNotEqual(subprocess.run(cmd,capture_output=True).returncode,0)
        self.assertEqual(out.read_bytes(),original)
    def test_hash(self):
        manifest=self.build();manifest["sha256"]="0"*64
        with self.assertRaises(ValueError):m.extract(self.archive,manifest)
    def test_identity(self):
        manifest=self.build();manifest["records"][0]["description"]="Wrong"
        with self.assertRaises(ValueError):m.extract(self.archive,manifest)
    def test_duplicate(self):
        self.nutrients+="6,1,1008,99,,,1\n"
        with self.assertRaises(ValueError):m.extract(self.archive,self.build())
    def test_path(self):
        with self.assertRaises(ValueError):m.extract(self.archive,self.build("../food.csv"))
    def test_wrong_basis_units(self):
        self.units=self.units.replace("1008,KCAL","1008,KJ")
        with self.assertRaises(ValueError):m.extract(self.archive,self.build())
    def test_missing_energy(self):
        self.nutrients=self.nutrients.replace("1,1,1008,99,,,1\n","")
        with self.assertRaises(ValueError):m.extract(self.archive,self.build())
    def test_release(self):
        manifest=self.build();manifest["releaseMonth"]="2026-10"
        with self.assertRaises(ValueError):m.extract(self.archive,manifest)
if __name__=="__main__":unittest.main()
