
import json
import smtplib
from string import Template
from email.message import EmailMessage
from html import escape
from pathlib import Path

folder = Path(__file__).parent

colors = {
    "urgent": "#991b1b",
    "high": "#dc2626",
    "moderate": "#b45309",
    "low": "#15803d"
}

disclaimer = (
    "Hackathon prototype. Not a medical device. "
    "It gives no medical advice and uses made-up data only."
)


def calculate_change(usual, current):
    if usual is None or current is None:
        return "N/A"

    return f"{current - usual:+g}"


def change_color(usual, current, higher_is_worse):
    if usual is None or current is None:
        return "#64748b"

    difference = current - usual

    if difference == 0:
        return "#64748b"

    worse = difference > 0 if higher_is_worse else difference < 0

    return "#dc2626" if worse else "#115e59"


def display_value(value, unit):
    if value is None:
        return "Not reported"

    return f"{value}{unit}"


def send_email(patient):

    if not patient["alert"]:
        print("No alert required.")
        return

    data = patient.copy()

    data["priority_color"] = colors.get(
        patient["priority"], "#64748b"
    )

    data["priority"] = patient["priority"].upper()

    data["symptoms"] = (
        ", ".join(patient["symptoms"])
        if patient["symptoms"] is not None
        else "Not reported"
    )

    if data["symptoms"] == "":
        data["symptoms"] = "None reported"

    data["missing_fields"] = (
        ", ".join(patient["missing_fields"]) or "None"
    )

    for metric, unit in [
        ("mood", "/5"),
        ("pain", "/10"),
        ("sleep", " h")
    ]:
        usual = patient[f"usual_{metric}"]
        current = patient[f"current_{metric}"]

        data[f"{metric}_change"] = calculate_change(
            usual, current
        )

        data[f"{metric}_color"] = change_color(
            usual, current, metric == "pain"
        )

        if metric == "sleep" and data["sleep_change"] != "N/A":
            data["sleep_change"] += " h"

        data[f"usual_{metric}"] = display_value(usual, unit)
        data[f"current_{metric}"] = display_value(current, unit)

    data["summary"] = (
        f'Mood: {data["usual_mood"]} to {data["current_mood"]}. '
        f'Pain: {data["usual_pain"]} to {data["current_pain"]}. '
        f'Sleep: {data["usual_sleep"]} to {data["current_sleep"]}.'
    )

    with open(folder / "email_template.html", encoding="utf-8") as file:
        template = Template(file.read())

    safe_data = {
        key: escape(str(value))
        for key, value in data.items()
    }

    html = template.substitute(safe_data)

    email = EmailMessage()

    email["From"] = "Mindstride <alerts@mindstride.test>"
    email["To"] = "Care Team <nurse@mindstride.test>"

    email["Subject"] = (
        f'{patient["patient_name"]} | '
        f'{data["priority"]} PRIORITY | '
        f'Day {patient["day"]}'
    )

    email.set_content(
        f'{patient["patient_name"]}\n'
        f'{data["summary"]}\n\n{disclaimer}'
    )

    email.add_alternative(html, subtype="html")

    with smtplib.SMTP("localhost", 1025) as server:
        server.send_message(email)

    print(f'Email sent for {patient["patient_name"]}')


if __name__ == "__main__":

    with open(folder / "sample_data.json", encoding="utf-8") as file:
        patients = json.load(file)

    priority_order = {
        "urgent": 4,
        "high": 3,
        "moderate": 2,
        "low": 1
    }

    patients.sort(
        key=lambda patient: priority_order[patient["priority"]]
    )

    for patient in patients:
        send_email(patient)
