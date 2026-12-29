
import type { Patient } from "../types";

type Props = {
    patients: Patient[];
    selectedPatientId: string;
    onSelectPatient: (id: string) => void;
    resolvedPatientIds: string[];
    onResolvePatient: (id: string) => void;
};

const priorityOrder: Record<Patient["status"], number> = {
    Emergency: 0,
    High: 1,
    Incomplete: 2,
    "No alert": 3,
};

const statusColors: Record<Patient["status"], string> = {
    Emergency: "#dc2626",
    High: "#d97706",
    Incomplete: "#64748b",
    "No alert": "#16a34a",
};

export default function PatientPriorityList({
    patients,
    selectedPatientId,
    onSelectPatient,
    resolvedPatientIds,
    onResolvePatient,
}: Props) {

    const sortedPatients = [...patients].sort((a, b) => {
        const aResolved = resolvedPatientIds.includes(a.id);
        const bResolved = resolvedPatientIds.includes(b.id);

        if (aResolved !== bResolved) {
            return aResolved ? 1 : -1;
        }

        return priorityOrder[a.status] - priorityOrder[b.status];
    });

    return (
        <section style={{ marginTop: "30px" }}>
            <h2>Patient Priorities</h2>

            <p>Select a patient to view their progression.</p>

            {sortedPatients.map((patient) => {
                const selected = patient.id === selectedPatientId;
                const resolved = resolvedPatientIds.includes(patient.id);

                return (
                    <div
                        key={patient.id}
                        style={{
                            padding: "16px",
                            marginBottom: "12px",
                            border: selected
                                ? "2px solid #2563eb"
                                : "1px solid #ddd",
                            borderLeft: `5px solid ${
                                resolved
                                    ? "#16a34a"
                                    : statusColors[patient.status]
                            }`,
                            borderRadius: "8px",
                            background: selected ? "#eff6ff" : "#ffffff",
                        }}
                    >
                        <button
                            type="button"
                            onClick={() => onSelectPatient(patient.id)}
                            style={{
                                display: "block",
                                width: "100%",
                                textAlign: "left",
                                border: "none",
                                background: "transparent",
                                cursor: "pointer",
                                color: "#222",
                                padding: 0,
                            }}
                        >
                            <div style={{
                                display: "flex",
                                justifyContent: "space-between",
                                alignItems: "center",
                            }}>
                                <h3>Patient {patient.id}</h3>

                                <strong style={{
                                    color: resolved
                                        ? "#16a34a"
                                        : statusColors[patient.status],
                                }}>
                                    {resolved ? "Resolved" : patient.status}
                                </strong>
                            </div>

                            <p>
                                Last check-in: {patient.lastCheckIn || "Unknown"}
                            </p>

                            {patient.alertReason && (
                                <p>{patient.alertReason}</p>
                            )}

                            {selected && (
                                <strong style={{ color: "#2563eb" }}>
                                    Currently viewing
                                </strong>
                            )}
                        </button>

                        {patient.status !== "No alert" && (
                            <button
                                type="button"
                                onClick={() => onResolvePatient(patient.id)}
                                style={{
                                    marginTop: "12px",
                                    padding: "8px 14px",
                                    borderRadius: "6px",
                                    border: "1px solid #ccc",
                                    cursor: "pointer",
                                    background: resolved ? "#f1f5f9" : "#16a34a",
                                    color: resolved ? "#334155" : "white",
                                }}
                            >
                                {resolved ? "Reopen" : "Resolved"}
                            </button>
                        )}
                    </div>
                );
            })}
        </section>
    );
}

