import argparse
import json
import re
import smtplib
from datetime import date, timedelta
from email.message import EmailMessage
from html import escape
from pathlib import Path
from string import Template
from urllib.request import urlopen

folder = Path(__file__).resolve().parent

DISCLAIMER = ("Hackathon prototype. Not a medical device. "
              "It gives no medical advice and uses made-up data only.")
COLORS = {"Emergency": "#991b1b", "High": "#b91c1c",
          "Moderate": "#b45309", "Low": "#475569",
          "Incomplete": "#b45309", "No alert": "#15803d"}
RANK = {"Emergency": 0, "High": 1, "Moderate": 2,
        "Low": 3, "Incomplete": 4, "No alert": 5}

SEND_STATUSES = {"Emergency", "High"}
METRICS = {"mood": "/5", "pain": "/10", "sleep": " h"}


def text(value):
    return escape(str(value))


def value_label(value, metric):
    return "Not reported" if value is None else f"{value:g}{METRICS[metric]}"


def difference(usual, current, metric):
    if usual is None or current is None:
        return "N/A"
    delta = round(current - usual, 2)
    return f"{delta:+g}" + (" h" if metric == "sleep" else "")


def alert_events(patient):
    events = []
    for item in patient["alertReason"].split(";"):
        item = item.strip()
        if not item:
            continue
        match = re.fullmatch(r"(\d{4}-\d{2}-\d{2}):\s*(.*)", item)
        if match:
            events.append((match.group(1), match.group(2)))
    return events


def priority_key(patient):
    return (RANK.get(patient["status"], 99),
            -len(alert_events(patient)), patient["id"])


def load_patients(url=None):
    if url:
        with urlopen(url, timeout=10) as response:
            payload = json.load(response)
    else:
        with open(folder / "sample_data.json", encoding="utf-8") as file:
            payload = json.load(file)
    if payload.get("status") != "ok":
        raise ValueError("Backend did not return status ok")
    return payload["patients"]


def comparison_rows(baseline, checkin):
    rows = []
    for metric in METRICS:
        usual, current = baseline.get(metric), checkin.get(metric)
        change = difference(usual, current, metric)
        color = "#475569"
        if usual is not None and current is not None:
            if (metric == "pain" and current > usual or
                    metric == "mood" and current < usual):
                color = "#b91c1c"
        rows.append(
            '<tr>'
            f'<td style="padding:10px;border-bottom:1px solid #e2e8f0;">{metric.title()}</td>'
            f'<td>{text(value_label(usual, metric))}</td>'
            f'<td>{text(value_label(current, metric))}</td>'
            f'<td style="color:{color};font-weight:bold;">{text(change)}</td>'
            '</tr>'
        )
    return "".join(rows)


def make_summary(patient, by_date):
    baseline = patient["baseline"]
    sentences = []
    for day, reason in alert_events(patient):
        checkin = by_date.get(day, {})
        metric = next((m for m in METRICS if reason.lower() == f"{m} alert"), None)
        if metric:
            usual, current = baseline.get(metric), checkin.get(metric)
            sentences.append(
                f"On {day}, {metric} was {value_label(current, metric)} "
                f"(usual: {value_label(usual, metric)}; "
                f"change: {difference(usual, current, metric)})."
            )
        else:
            sentences.append(f"On {day}: {reason}.")
    return " ".join(sentences) or patient["alertReason"] or "No alert reason provided."


def missing_information(patient, by_date):
    missing = []
    for metric in METRICS:
        if patient["baseline"].get(metric) is None:
            missing.append(f"Usual {metric}: unavailable")
    for day, checkin in sorted(by_date.items()):
        for metric in METRICS:
            if checkin.get(metric) is None:
                missing.append(f"{day}: {metric} not reported")
    if by_date:
        first, last = map(date.fromisoformat, (min(by_date), max(by_date)))
        day = first
        while day <= last:
            if day.isoformat() not in by_date:
                missing.append(f"{day.isoformat()}: no check-in")
            day += timedelta(days=1)
    return "; ".join(missing) or "No missing numeric answers or internal check-in dates found."


def build_message(patient):
    by_date = {c["date"]: c for c in patient["checkIns"]}
    baseline = patient["baseline"]
    latest_day = patient["lastCheckIn"]
    latest = by_date.get(latest_day, {})
    status = patient["status"]
    summary = make_summary(patient, by_date)
    missing = missing_information(patient, by_date)

    events = []
    event_plain = []
    ordered = sorted(alert_events(patient),
                     key=lambda e: ("emergency" in e[1].lower(), e[0]),
                     reverse=True)
    for day, reason in ordered:
        checkin = by_date.get(day, {})
        metric = next((m for m in METRICS if reason.lower() == f"{m} alert"), None)
        details = ""
        if metric:
            usual, current = baseline.get(metric), checkin.get(metric)
            details = (f"{metric.title()}: {value_label(usual, metric)} usual "
                       f"→ {value_label(current, metric)} reported "
                       f"({difference(usual, current, metric)}).")
        symptoms = checkin.get("symptoms")
        symptom_label = symptoms if symptoms else "No symptom text provided"
        events.append(
            '<div style="padding:12px 0;border-bottom:1px solid #e2e8f0;">'
            f'<strong>{text(day)} · {text(reason)}</strong>'
            f'<div style="margin-top:5px;">{text(details)}</div>'
            f'<div style="margin-top:5px;color:#475569;">Reported text: {text(symptom_label)}</div>'
            '</div>'
        )
        event_plain.append(f"{day}: {reason}. {details} Reported text: {symptom_label}")

    data = {
        "patient_id": text(patient["id"]),
        "priority": text(status.upper()),
        "priority_color": COLORS[status],
        "latest_day": text(latest_day),
        "summary": text(summary),
        "alert_reason": text(patient["alertReason"]),
        "alert_events": "".join(events) or "<p>No dated alert events supplied.</p>",
        "latest_rows": comparison_rows(baseline, latest),
        "latest_symptoms": text(latest.get("symptoms") or "No symptom text provided"),
        "missing_fields": text(missing),
        "disclaimer": text(DISCLAIMER),
    }

    template = Template((folder / "email_template.html").read_text(encoding="utf-8"))
    email = EmailMessage()
    email["From"] = "Mindstride <alerts@mindstride.test>"
    email["To"] = "Healthcare Provider <provider@mindstride.test>"
    email["Subject"] = f'[{status.upper()}] {patient["id"]} | Patient check-in alert'
    latest_plain = "\n".join(
        f"{m.title()}: {value_label(baseline.get(m), m)} usual; "
        f"{value_label(latest.get(m), m)} latest; "
        f"change {difference(baseline.get(m), latest.get(m), m)}"
        for m in METRICS
    )
    email.set_content(
        f'{status.upper()} | {patient["id"]}\n\nHello Healthcare Provider,\n\n'
        f"Recorded alert summary:\n{summary}\n\n"
        + "\n".join(event_plain)
        + f"\n\nLatest check-in: {latest_day}\n{latest_plain}\n"
        f"Reported text: {latest.get('symptoms') or 'No symptom text provided'}\n"
        f"Missing information: {missing}\n\n{DISCLAIMER}"
    )
    email.add_alternative(template.substitute(data), subtype="html")
    return email


def send_email(patient):
    if patient["status"] not in SEND_STATUSES:
        return False
    email = build_message(patient)
    with smtplib.SMTP("localhost", 1025, timeout=10) as server:
        server.send_message(email)
    print(f'Email sent for {patient["id"]} ({patient["status"]})')
    return True


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--url", help="Adhiya's actual JSON endpoint (optional)")
    parser.add_argument("--preview", action="store_true", help="List patients without sending")
    args = parser.parse_args()

    patients = sorted(load_patients(args.url), key=priority_key)
    unknown = {p["status"] for p in patients} - COLORS.keys()
    if unknown:
        raise ValueError(f"Unrecognized patient statuses: {unknown}")

    print("PATIENT PRIORITY LIST")
    for patient in patients:
        print(f'{patient["id"]} | {patient["status"]} | '
              f'{"SEND" if patient["status"] in SEND_STATUSES else "NO DETERIORATION EMAIL"}')
    if args.preview:
        return
    for patient in reversed(patients):
        send_email(patient)


if __name__ == "__main__":
    main()
