
import { useState, useRef } from "react";
import PatientPriorityList from "../components/PatientPriorityList";
import PatientGraph from "../components/PatientGraph";
import type { Patient } from "../types";
import patientResponse from "../test_data/patient_response.json";

export default function Home() {
    const patients = patientResponse.patients as Patient[];

    const [selectedPatientId, setSelectedPatientId] =
        useState(patients[0]?.id ?? "");

    const [resolvedPatientIds, setResolvedPatientIds] =
        useState<string[]>([]);

    const graphRef = useRef<HTMLDivElement>(null);

    function handleSelectPatient(id: string) {
        setSelectedPatientId(id);

        setTimeout(() => {
            graphRef.current?.scrollIntoView({
                behavior: "smooth",
                block: "start",
            });
        }, 50);
    }

    function handleResolvePatient(id: string) {
        setResolvedPatientIds((previous) =>
            previous.includes(id)
                ? previous.filter((patientId) => patientId !== id)
                : [...previous, id]
        );
    }

    return (
        <main>
            <h1>Provider Dashboard</h1>
            <p>Monitor patient check-ins and alerts.</p>

            <PatientPriorityList
                patients={patients}
                selectedPatientId={selectedPatientId}
                onSelectPatient={handleSelectPatient}
                resolvedPatientIds={resolvedPatientIds}
                onResolvePatient={handleResolvePatient}
            />

            <div ref={graphRef} style={{ scrollMarginTop: "20px" }}>
                <PatientGraph
                    patients={patients}
                    selectedPatientId={selectedPatientId}
                    onSelectPatient={setSelectedPatientId}
                />
            </div>
        </main>
    );
}
