
import type { Patient } from "../types";

type Props = {
    patients: Patient[];
    selectedPatientId: string;
    summaries: Record<string, string>;
    onSelectPatient: (id: string) => void;
    resolvedAlertIds: string[];
    onResolvePatient: (alertId: string) => void;
};

const priorityOrder: Record<Patient["status"], number> = {
    Emergency: 0,
    High: 1,
    Incomplete: 2,
    "No alert": 3,
};

const statusClass: Record<Patient["status"], string> = {
    Emergency: "emergency",
    High: "high",
    Incomplete: "incomplete",
    "No alert": "no-alert",
};

export default function PatientPriorityList({
    patients,
    selectedPatientId,
    summaries,
    onSelectPatient,
    resolvedAlertIds,
    onResolvePatient,
}: Props) {

    const sortedPatients = [...patients].sort((a, b) => {
        const aResolved = !!a.alertId && resolvedAlertIds.includes(a.alertId);
        const bResolved = !!b.alertId && resolvedAlertIds.includes(b.alertId);

        if (aResolved !== bResolved) {
            return aResolved ? 1 : -1;
        }

        return priorityOrder[a.status] - priorityOrder[b.status];
    });

    return (
        <section className="priority-section">
            <div className="section-heading">
                <div>
                    <p className="eyebrow">PATIENT OVERVIEW</p>
                    <h2>Patient Priorities</h2>
                    <p className="muted">
                        Select a patient to review their check-in history.
                    </p>
                </div>

                <span className="patient-count">
                    {patients.length} patients
                </span>
            </div>

            <div className="patient-list">
                {sortedPatients.map((patient) => {
                    const selected = patient.id === selectedPatientId;

                    const resolved =
                        !!patient.alertId &&
                        resolvedAlertIds.includes(patient.alertId);

                    return (
                        <article
                            key={patient.id}
                            className={`patient-card ${
                                selected ? "patient-selected" : ""
                            } ${resolved ? "patient-resolved" : ""}`}
                        >
                            <button
                                type="button"
                                className="patient-select"
                                onClick={() => onSelectPatient(patient.id)}
                            >
                                <div className="patient-card-top">
                                    <div className="patient-identity">
                                        <div className="patient-avatar">
                                            {patient.id.slice(-2)}
                                        </div>

                                        <div>
                                            <h3>Patient {patient.id}</h3>
                                            <p>
                                                Last check-in:{" "}
                                                {patient.lastCheckIn || "Unknown"}
                                            </p>
                                        </div>
                                    </div>

                                    <span
                                        className={`priority-badge ${
                                            resolved
                                                ? "resolved"
                                                : statusClass[patient.status]
                                        }`}
                                    >
                                        {resolved ? "Resolved" : patient.status}
                                    </span>
                                </div>

                                {(summaries[patient.id] || patient.alertReason) && (
                                    <div className="patient-alert-reason">
                                        <strong>AI-generated summary</strong>
                                        <p>
                                            {summaries[patient.id] || patient.alertReason}
                                        </p>
                                    </div>
                                )}

                                {selected && (
                                    <span className="viewing-label">
                                        Currently viewing
                                    </span>
                                )}
                            </button>

                            {patient.status !== "No alert" && (
                                <div className="patient-card-actions">
                                    <button
                                        type="button"
                                        className={
                                            resolved
                                                ? "small-secondary-button"
                                                : "small-resolve-button"
                                        }
                                        disabled={!patient.alertId || resolved}
                                        onClick={() => {
                                            if (patient.alertId && !resolved) {
                                                onResolvePatient(patient.alertId);
                                            }
                                        }}
                                    >
                                        {resolved ? "Resolved" : "Resolve"}
                                    </button>
                                </div>
                            )}
                        </article>
                    );
                })}
            </div>
        </section>
    );
}
