
import { useState, useRef } from "react";
import type { ChangeEvent } from "react";
import PatientPriorityList from "../components/PatientPriorityList";
import PatientGraph from "../components/PatientGraph";
import type { Patient, ScanResponse } from "../types";
import { scanDatabase } from "../service/api";

export default function Home() {
    const [file, setFile] = useState<File | null>(null);
    const [scanResult, setScanResult] = useState<ScanResponse | null>(null);

    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");

    const [selectedPatientId, setSelectedPatientId] = useState("");

    const [resolvedPatientIds, setResolvedPatientIds] =
        useState<string[]>([]);

    const graphRef = useRef<HTMLDivElement>(null);
    const priorityListRef = useRef<HTMLDivElement>(null);

    const patients : Patient[] = scanResult?.patients ?? [];
    function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
        const selectedFile = e.target.files?.[0] ?? null;
        setFile(selectedFile);
        setError("");
    }

    async function handleScan() {
        if (!file) {
            setError("Please select an Excel file first.");
            return;
        }

        setLoading(true);
        setError("");

        try {
            const result = await scanDatabase(file);

            setScanResult(result);
            setSelectedPatientId(result.patients[0]?.id ?? "");
            setResolvedPatientIds([]);
        } catch (err) {
            setError(
                err instanceof Error ? err.message : "Database scan failed."
            );
        } finally {
            setLoading(false);
        }
    }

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

    function handleResolveFromGraph() {
    if (!selectedPatientId) return;

    handleResolvePatient(selectedPatientId);

    priorityListRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
    });
}


return (
    <main>
        <h1>Healthcare Provider Dashboard</h1>
        <p>Monitor patient check-ins and alerts.</p>

        <section>
            <h2>Scan Database</h2>
            <input
                type="file"
                accept=".xlsx,.xls"
                onChange={handleFileChange}
            />

            <button
                type="button"
                onClick={handleScan}
                disabled={!file || loading}
            >
                {loading ? "Scanning..." : "Scan Database"}
            </button>

            {file && <p>Selected: {file.name}</p>}
            {error && <p style={{ color: "red" }}>{error}</p>}
        </section>

        {scanResult && (
            <>
                <p>
                    Successfully scanned {patients.length} patients.
                </p>

                <div ref={priorityListRef}>
                    <PatientPriorityList
                        patients={patients}
                        selectedPatientId={selectedPatientId}
                        onSelectPatient={handleSelectPatient}
                        resolvedPatientIds={resolvedPatientIds}
                        onResolvePatient={handleResolvePatient}
                    />
                </div>

                <div
                    ref={graphRef}
                    style={{
                        scrollMarginTop: "20px",
                        display: "flex",
                        alignItems: "flex-start",
                        gap: "20px",
                    }}
                >
                    <div style={{ flex: 1, minWidth: 0 }}>
                        <PatientGraph
                            patients={patients}
                            selectedPatientId={selectedPatientId}
                            onSelectPatient={setSelectedPatientId}
                        />
                    </div>

                    {selectedPatientId && (
                        <button
                            onClick={handleResolveFromGraph}
                            style={{ height: "fit-content" }}
                        >
                            {resolvedPatientIds.includes(selectedPatientId)
                                ? "Reopen"
                                : "Resolve"}
                        </button>
                    )}
                </div>
            </>
        )}

    </main>
);
}