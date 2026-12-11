import hashlib,tempfile,unittest
from pathlib import Path
from .hosted_restricted_connection_candidate import config,ROLE,PROJECT
from .contracts import Hold

class RestrictedConnectionConfig(unittest.TestCase):
    def test_exact_tls_configuration(self):
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)/"fixture-ca.pem";p.write_text("synthetic config only")
            digest=hashlib.sha256(p.read_bytes()).hexdigest()
            host="aws-0-us-east-1.pooler.supabase.com";password="x"*40
            r=config(host,p,digest,password)
            self.assertEqual((r["host"],r["port"],r["dbname"],r["user"],r["sslmode"],r["sslrootcert"],r["prepare_threshold"],r["gssencmode"]),(host,6543,"postgres",ROLE+"."+PROJECT,"verify-full",str(p.resolve()),None,"disable"))
            for bad in ("localhost","db."+PROJECT+".supabase.co",host+".evil.example",host+":5432",host+"?sslmode=disable","https://"+host,"aws-0-us-east-1.pooler.supabase.com@evil.example"):
                with self.assertRaises(Hold):config(bad,p,digest,password)
            for bad in ("0"*64,"","not-a-digest"):
                with self.assertRaises(Hold):config(host,p,bad,password)
            for bad in ("","short"):
                with self.assertRaises(Hold):config(host,p,digest,bad)
            link=Path(tmp)/"link.pem";link.symlink_to(p)
            with self.assertRaises(Hold):config(host,link,digest,password)
            with self.assertRaises(Hold):config(host,Path(tmp)/"missing",digest,password)
            print("HOSTED_TLS_CONFIG_SMOKE_PASS; denials=14; network=false; release_admission=false")

    def test_exact_certificate_bytes_and_size(self):
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)/"fixture-ca.pem"
            raw=b"synthetic certificate bytes\n"
            p.write_bytes(raw)
            digest=hashlib.sha256(raw).hexdigest()
            host="aws-0-us-east-1.pooler.supabase.com"
            config(host,p,digest,"x"*40)
            p.write_bytes(raw.rstrip(b"\n"))
            with self.assertRaises(Hold):config(host,p,digest,"x"*40)
            oversized=b"x"*65537
            p.write_bytes(oversized)
            with self.assertRaises(Hold):config(host,p,hashlib.sha256(oversized).hexdigest(),"x"*40)

# Owner-authorized read-only qualification trigger; no change to connection code.
