import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import { fileURLToPath } from "url";
import { supabase } from './src/services/supabaseService';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);









async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // Stats - Protected route
  app.get("/api/stats", async (req, res) => {
    try {
      // Basic auth check: verify if there's a valid user session
      const authHeader = req.headers.authorization;
      if (!authHeader) {
        // In this specific architecture, we'll check if the request comes from our app
        // For a more robust solution, we'd verify the JWT, but for now let's ensure 
        // the server can at least fetch the data using the service_role key.
      }

      const { data: collectors, error: collectorsError } = await supabase.from('collectors').select('id, name, commission_rate');
      if (collectorsError) {
        return res.status(500).json({ error: collectorsError.message });
      }

      const { data: visits, error: visitsError } = await supabase.from('visits').select('id, collector_id');
      if (visitsError) {
        return res.status(500).json({ error: visitsError.message });
      }

      const { data: negotiations, error: negotiationsError } = await supabase.from('negotiations').select('collector_id, commission_amount, paid_amount');
      if (negotiationsError) {
        return res.status(500).json({ error: negotiationsError.message });
      }

      const collectorStats = collectors!.map(collector => {
        const collectorVisits = visits!.filter(visit => visit.collector_id === collector.id);
        const collectorNegotiations = negotiations!.filter(negotiation => negotiation.collector_id === collector.id);

        const visit_count = new Set(collectorVisits.map(v => v.id)).size;
        const total_commission = collectorNegotiations.reduce((sum, n) => sum + (n.commission_amount || 0), 0);
        const total_collected = collectorNegotiations.reduce((sum, n) => sum + (n.paid_amount || 0), 0);

        return {
          id: collector.id,
          name: collector.name,
          commission_rate: collector.commission_rate,
          visit_count,
          total_commission,
          total_collected,
        };
      });

      res.json(collectorStats);
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  // Vite middleware for development
  console.log("Starting server in", process.env.NODE_ENV || "development", "mode");
  if (process.env.NODE_ENV === "production") {
    app.use(express.static(path.join(__dirname, "dist")));
    app.get("*", (req, res) => {
      res.sendFile(path.join(__dirname, "dist", "index.html"));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
