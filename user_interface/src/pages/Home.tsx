import { useState } from "react";
import { scanDatabase } from "../service/api";
import PatientGraph from "../components/PatientGraph";

export default function Home() {
    const [loading, setLoading] = useState(false);
    const [results, setResults] = useState<any>(null);
    const [error, setError] = useState("");

    async function handleScan() {
        setLoading(true);
        setError("");

        try {
            const data = await scanDatabase();
            setResults(data);
        } catch (err) {
            setError("Unable to scan database.");
        } finally {
            setLoading(false);
        }
    }

    return (
        <main>
            <h1>Provider Dashboard</h1>
            <p>Monitor patient check-ins and alerts.</p>

            <button onClick={handleScan} disabled={loading}>
                {loading ? "Scanning..." : "Scan Database"}
            </button>

            {error && <p>{error}</p>}

            {results && (
                <pre>{JSON.stringify(results, null, 2)}</pre>
            )}
            <PatientGraph />
        </main>
    );
}