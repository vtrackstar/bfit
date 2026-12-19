"""Local synthetic sprint analysis dashboard preview; no server or live data."""
import argparse
import html
from pathlib import Path
from .sprint_analysis import preview_csv, analyze

SAMPLE = """athlete_id,test_date,protocol_id,protocol_version,distance_m,total_time_s,athlete_name,group,session_id,start_type,rep_number,split_distance_m,split_order,split_time_s,surface,context,source,source_device
SYN-001,2026-04-01,10m,v1,10,1.82,Athlete 01,Varsity,SPR-01,standing,1,5,1,0.91,track,dry,manual,synthetic
SYN-001,2026-04-01,10m,v1,10,1.82,Athlete 01,Varsity,SPR-01,standing,1,10,2,0.91,track,dry,manual,synthetic
SYN-001,2026-04-01,10m,v1,10,1.86,Athlete 01,Varsity,SPR-01,standing,2,5,1,0.93,track,dry,manual,synthetic
SYN-001,2026-04-01,10m,v1,10,1.86,Athlete 01,Varsity,SPR-01,standing,2,10,2,0.93,track,dry,manual,synthetic
SYN-002,2026-04-01,10m,v1,10,1.91,Athlete 02,Varsity,SPR-01,standing,1,5,1,0.96,track,dry,manual,synthetic
SYN-002,2026-04-01,10m,v1,10,1.91,Athlete 02,Varsity,SPR-01,standing,1,10,2,0.95,track,dry,manual,synthetic
SYN-003,2026-04-02,10m,v1,10,1.98,Athlete 03,JV,SPR-02,standing,1,5,1,0.99,track,dry,manual,synthetic
SYN-003,2026-04-02,10m,v1,10,2.01,Athlete 03,JV,SPR-02,standing,2,5,1,1.00,track,dry,manual,synthetic
"""

def build():
    preview = preview_csv(SAMPLE)
    if preview["status"] != "preview_only" or preview["rejected"] or preview["duplicate_rows"]:
        raise RuntimeError("synthetic dashboard fixture failed validation")
    return {"analysis": analyze(preview["accepted"]), "observations": preview["accepted"],
            "notice": "Synthetic demonstration only. No athlete records, live uploads or connected timing devices."}


def render(report):
    esc = lambda x: html.escape(str(x if x is not None else "—"))
    observations = report["observations"]
    rows = "".join(
        f'<tr data-athlete="{esc(o.athlete_id)}" data-group="{esc(o.group or "Unassigned")}" data-date="{esc(o.test_date)}">'
        f'<td>{esc(o.athlete_id)}</td><td>{esc(o.athlete_name)}</td><td>{esc(o.group)}</td><td>{esc(o.test_date)}</td>'
        f'<td>{esc(o.protocol_id)} / {esc(o.protocol_version)}</td><td>{esc(o.distance_m)} m</td>'
        f'<td>{esc(o.total_time_s)} s</td><td>{esc(o.rep_number)}</td><td>{esc(o.source_row)}</td></tr>'
        for o in observations if o.split_order in (None, 1))
    team = report["analysis"]["teams"]
    team_rows = "".join(
        f'<tr><td>{esc(name)}</td><td>{data["athletes"]}</td><td>{data["observations"]}</td>'
        f'<td>{", ".join(esc(x["protocol"]["protocol_id"]) for x in data["protocol_profiles"])}</td></tr>'
        for name, data in team.items())
    athletes = report["analysis"]["athletes"]
    cards = "".join(
        f'<article class="athlete"><h3>{esc(data["display_name"] or athlete_id)}</h3><p>{esc(athlete_id)} · {esc(", ".join(data["groups"]) or "Unassigned")}</p>'
        f'<strong>{data["observations"]}</strong><small> recorded observation rows</small>'
        + "".join(f'<p>{esc(p["protocol"]["protocol_id"])} ({esc(p["protocol"]["distance_m"])} m): best {esc(p["efforts"]["best_s"])} s · mean {esc(p["efforts"]["mean_s"])} s · range {esc(p["efforts"]["range_s"])} s</p>' for p in data["protocol_profiles"])
        + '</article>' for athlete_id, data in athletes.items())
    return f"""<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>BFit sprint analysis · synthetic preview</title>
<style>
:root{{color-scheme:light;--ink:#172334;--muted:#526174;--line:#d9e1e8;--panel:#fff;--bg:#f3f6f8;--accent:#245d50}}
*{{box-sizing:border-box}}body{{margin:0;background:var(--bg);color:var(--ink);font:16px/1.5 system-ui,sans-serif}}
main{{max-width:1200px;margin:auto;padding:24px}}h1{{margin-bottom:4px}}h2{{font-size:1.2rem}}.muted,small{{color:var(--muted)}}
.notice{{background:#fff4d7;border:1px solid #d7b96b;border-left:5px solid #98721b;padding:14px;border-radius:8px}}
.panel{{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:18px;margin:18px 0}}
.cards{{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px}}
.athlete{{border:1px solid var(--line);border-radius:10px;padding:14px;background:#fbfcfd}}.athlete h3{{margin:0}}
.filters{{display:flex;gap:12px;flex-wrap:wrap}}label{{display:grid;gap:4px;font-weight:600}}input,select{{min-height:42px;border:1px solid #8495a5;border-radius:8px;padding:8px;font:inherit}}
.scroll{{overflow-x:auto}}table{{border-collapse:collapse;width:100%;min-width:760px;text-align:left}}th,td{{padding:10px;border-bottom:1px solid var(--line);white-space:nowrap}}th{{background:#edf2f5}}
@media(max-width:600px){{main{{padding:14px}}.panel{{padding:13px}}}}
</style></head><body><main><h1>BFit sprint analysis</h1><p class="muted">Coach dashboard concept · local preview</p>
<p class="notice"><strong>{esc(report["notice"])}</strong></p>
<section class="panel"><h2>Roster snapshot</h2><div class="cards">{cards}</div></section>
<section class="panel"><h2>Team / group overview</h2><div class="scroll"><table><thead><tr><th>Group</th><th>Athletes</th><th>Observation rows</th><th>Protocols</th></tr></thead><tbody>{team_rows}</tbody></table></div></section>
<section class="panel"><h2>Recorded efforts</h2><div class="filters">
<label>Athlete ID<input id="athlete-filter" type="search" placeholder="Search athlete"></label>
<label>Group<select id="group-filter"><option value="">All groups</option>{''.join(f'<option>{esc(x)}</option>' for x in team)}</select></label>
<label>From date<input id="date-filter" type="date"></label>
</div><p class="muted">Each effort appears once in this table; split rows remain in the source preview/export. Source row is retained for audit.</p>
<div class="scroll"><table id="effort-table"><thead><tr><th>Athlete ID</th><th>Name</th><th>Group</th><th>Date</th><th>Protocol</th><th>Distance</th><th>Total time</th><th>Rep</th><th>Source row</th></tr></thead><tbody>{rows}</tbody></table></div>
<p id="empty-state" hidden>No observations match these filters.</p></section>
<section class="panel"><h2>How to interpret this</h2><p>Results are grouped only when protocol, version, distance, start type, surface and context match. This preview does not infer readiness, fatigue, injury risk, causal training effects, or prescribe training. Timing precision is not inferred from the source label.</p></section>
<script>
const athlete=document.getElementById('athlete-filter'),group=document.getElementById('group-filter'),day=document.getElementById('date-filter');
function filterRows(){{let shown=0;for(const row of document.querySelectorAll('#effort-table tbody tr')){{const ok=(!athlete.value||row.dataset.athlete.toLowerCase().includes(athlete.value.toLowerCase()))&&(!group.value||row.dataset.group===group.value)&&(!day.value||row.dataset.date>=day.value);row.hidden=!ok;if(ok)shown++;}}document.getElementById('empty-state').hidden=shown!==0;}}
for(const control of [athlete,group,day])control.addEventListener('input',filterRows);
</script></main></body></html>"""


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--html",type=Path,help="Write a local synthetic HTML dashboard preview")
    args=parser.parse_args()
    report=build()
    if args.html: args.html.write_text(render(report),encoding="utf-8")
    else: print({"status":"synthetic_dashboard_ready","athletes":len(report["analysis"]["athletes"]),
                 "groups":len(report["analysis"]["teams"]),"observations":len(report["observations"])})

if __name__=="__main__": main()
