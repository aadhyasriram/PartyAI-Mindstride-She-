import os
from ai_summary import generate_ai_summary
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

DISCLAIMER = (
    "Hackathon prototype. Not a medical device. "
    "It gives no medical advice and uses made-up data only."
)

COLORS = {
    "Emergency": "#991b1b",
    "High": "#b45309",
    "Moderate": "#d97706",
    "Low": "#475569",
    "Incomplete": "#1d4ed8",
    "No alert": "#15803d"
}

ICONS = {
    "Emergency": "🔴",
    "High": "🟠",
    "Incomplete": "🔵",
    "No alert": "🟢"
}

RANK = {
    "Emergency": 0,
    "High": 1,
    "Moderate": 2,
    "Low": 3,
    "Incomplete": 4,
    "No alert": 5
}

SEND_STATUSES = {"Emergency", "High", "Incomplete"}

METRICS = {
    "mood": "/5",
    "pain": "/10",
    "sleep": " h"
}


def text(value):
    return escape(str(value))


def value_label(value, metric):
    if value is None:
        return "Not reported"

    return f"{value:g}{METRICS[metric]}"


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

        match = re.fullmatch(
            r"(\d{4}-\d{2}-\d{2}):\s*(.*)", item
        )

        if match:
            events.append((match.group(1), match.group(2)))

    return events


def priority_key(patient):
    return (
        RANK.get(patient["status"], 99),
        -len(alert_events(patient)),
        patient["id"]
    )


def load_patients(url=None):
    if url:
        with urlopen(url, timeout=10) as response:
            payload = json.load(response)

    else:
        with open(
            folder / "patient_response.json",
            encoding="utf-8"
        ) as file:
            payload = json.load(file)

    if payload.get("status") != "ok":
        raise ValueError("Backend did not return status ok")

    return payload["patients"]


def comparison_rows(baseline, checkin):
    rows = []

    for metric in METRICS:
        usual = baseline.get(metric)
        current = checkin.get(metric)

        change = difference(usual, current, metric)

        color = "#475569"

        if usual is not None and current is not None:

            if (
                metric == "pain" and current > usual
                or metric == "mood" and current < usual
            ):
                color = "#b91c1c"

        rows.append(
            '<tr>'
            f'<td style="padding:10px;border-bottom:1px solid #e2e8f0;">'
            f'{metric.title()}</td>'
            f'<td>{text(value_label(usual, metric))}</td>'
            f'<td>{text(value_label(current, metric))}</td>'
            f'<td style="color:{color};font-weight:bold;">'
            f'{text(change)}</td>'
            '</tr>'
        )

    return "".join(rows)



def make_summary(patient, by_date):
    baseline = patient["baseline"]
    sentences = []

    for day, reason in alert_events(patient):
        checkin = by_date.get(day, {})

        metric = next(
            (
                m for m in METRICS
                if reason.lower() == f"{m} alert"
            ),
            None
        )

        if metric:
            usual = baseline.get(metric)
            current = checkin.get(metric)

            sentences.append(
                f"On {day}, {metric} was "
                f"{value_label(current, metric)} "
                f"(usual: {value_label(usual, metric)}; "
                f"change: {difference(usual, current, metric)})."
            )

        else:
            sentences.append(f"On {day}: {reason}.")

    if (
        sentences
        and patient["status"] in {"High", "Emergency"}
        and os.getenv("GEMINI_DEMO") == "1"
    ):
        return generate_ai_summary(sentences)

    return (
        " ".join(sentences)
        or patient["alertReason"]
        or "No alert reason provided."
    )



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
        first = date.fromisoformat(min(by_date))
        last = date.fromisoformat(max(by_date))

        day = first

        while day <= last:

            if day.isoformat() not in by_date:
                missing.append(f"{day.isoformat()}: no check-in")

            day += timedelta(days=1)

    return (
        "; ".join(missing)
        or "No missing numeric answers or internal check-in dates found."
    )


def build_message(patient):

    by_date = {
        c["date"]: c for c in patient["checkIns"]
    }

    baseline = patient["baseline"]
    latest_day = patient["lastCheckIn"]
    latest = by_date.get(latest_day, {})
    status = patient["status"]

    summary = make_summary(patient, by_date)
    missing = missing_information(patient, by_date)

    incomplete = status == "Incomplete"

    if incomplete:
        message_label = "INFORMATION REQUIRED"
        summary_heading = "Information to confirm"
        reason_heading = "Why confirmation is required"

        summary = patient["alertReason"]

        follow_up = (
            "Please confirm the missing information with the patient. "
            "This notification does not establish patient deterioration."
        )

    else:
        message_label = "PATIENT ALERT"
        summary_heading = "Recorded alert summary"
        reason_heading = "Why this alert was triggered"
        follow_up = ""

    events = []
    event_plain = []

    ordered = sorted(
        alert_events(patient),
        key=lambda e: (
            "emergency" in e[1].lower(),
            e[0]
        ),
        reverse=True
    )

    for day, reason in ordered:

        checkin = by_date.get(day, {})

        metric = next(
            (
                m for m in METRICS
                if reason.lower() == f"{m} alert"
            ),
            None
        )

        details = ""

        if metric:
            usual = baseline.get(metric)
            current = checkin.get(metric)

            details = (
                f"{metric.title()}: "
                f"{value_label(usual, metric)} usual "
                f"→ {value_label(current, metric)} reported "
                f"({difference(usual, current, metric)})."
            )

        symptom_label = (
            checkin.get("symptoms")
            or "No symptom text provided"
        )

        events.append(
            '<div style="padding:12px 0;'
            'border-bottom:1px solid #e2e8f0;">'
            f'<strong>{text(day)} · {text(reason)}</strong>'
            f'<div style="margin-top:5px;">{text(details)}</div>'
            '<div style="margin-top:5px;color:#475569;">'
            f'Reported text: {text(symptom_label)}</div>'
            '</div>'
        )

        event_plain.append(
            f"{day}: {reason}. {details} "
            f"Reported text: {symptom_label}"
        )

    data = {
        "patient_id": text(patient["id"]),
        "priority": text(status.upper()),
        "priority_color": COLORS[status],
        "latest_day": text(latest_day),
        "summary": text(summary),
        "summary_heading": text(summary_heading),
        "message_label": text(message_label),
        "reason_heading": text(reason_heading),

        "follow_up": (
            '<div style="background:#eff6ff;'
            'border-left:4px solid #1d4ed8;'
            'padding:15px;margin:16px 0;color:#1e40af;">'
            '<strong>Patient confirmation required</strong>'
            f'<p>{text(follow_up)}</p></div>'
            if incomplete else ""
        ),

        "alert_reason": text(patient["alertReason"]),
        "alert_events": "".join(events),
        "latest_rows": comparison_rows(baseline, latest),

        "latest_symptoms": text(
            latest.get("symptoms")
            or "No symptom text provided"
        ),

        "missing_fields": text(missing),
        "disclaimer": text(DISCLAIMER)
    }

    template = Template(
        (folder / "email_template.html").read_text(
            encoding="utf-8"
        )
    )

    email = EmailMessage()

    email["From"] = "Mindstride <alerts@mindstride.test>"
    email["To"] = "Healthcare Provider <provider@mindstride.test>"

    priority_icon = ICONS.get(status, "⚪")

    subject_label = (
        "Confirmation required"
        if incomplete
        else "Patient check-in alert"
    )

    email["Subject"] = (
        f'{priority_icon} {patient["id"]} | '
        f'{status.upper()} | {subject_label}'
    )

    email["X-Tags"] = status

    latest_plain = "\n".join(
        f"{m.title()}: "
        f"{value_label(baseline.get(m), m)} usual; "
        f"{value_label(latest.get(m), m)} latest; "
        f"change {difference(baseline.get(m), latest.get(m), m)}"
        for m in METRICS
    )

    email.set_content(
        f'{status.upper()} | {patient["id"]}\n\n'
        "Hello Healthcare Provider,\n\n"
        f"{summary_heading}:\n{summary}\n\n"
        f"{follow_up}\n\n"
        + "\n".join(event_plain)
        + f"\n\nLatest check-in: {latest_day}\n"
        f"{latest_plain}\n"
        f"Reported text: "
        f"{latest.get('symptoms') or 'No symptom text provided'}\n"
        f"Missing information: {missing}\n\n"
        f"{DISCLAIMER}"
    )

    email.add_alternative(
        template.substitute(data),
        subtype="html"
    )

    return email


def send_email(patient):

    if patient["status"] not in SEND_STATUSES:
        return False

    email = build_message(patient)

    with smtplib.SMTP(
        "localhost", 1025, timeout=10
    ) as server:

        server.send_message(email)

    print(
        f'Email sent for {patient["id"]} '
        f'({patient["status"]})'
    )

    return True


def main():

    parser = argparse.ArgumentParser()

    parser.add_argument(
        "--url",
        help="Backend JSON endpoint (optional)"
    )

    parser.add_argument(
        "--preview",
        action="store_true",
        help="List patients without sending emails"
    )

    args = parser.parse_args()

    patients = sorted(
        load_patients(args.url),
        key=priority_key
    )

    unknown = {
        p["status"] for p in patients
    } - COLORS.keys()

    if unknown:
        raise ValueError(
            f"Unrecognized patient statuses: {unknown}"
        )

    print("PATIENT PRIORITY LIST")

    for patient in patients:

        if patient["status"] == "Incomplete":
            action = "CONFIRM"

        elif patient["status"] in SEND_STATUSES:
            action = "SEND"

        else:
            action = "SKIP"

        print(
            f'{patient["id"]} | '
            f'{patient["status"]} | {action}'
        )

    if args.preview:
        return

    for patient in reversed(patients):
        send_email(patient)


if __name__ == "__main__":
    main()
