import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const app = express();
app.use(express.json());
app.use(express.static(join(__dirname, 'public')));

const PORT = process.env.PORT || 3002;

// Health check
app.get('/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Phase 1: Plan (JSON response)
app.post('/api/plan', async (req: Request, res: Response) => {
  const { prompt } = req.body;

  if (!prompt || typeof prompt !== 'string') {
    res.status(400).json({ error: 'Prompt is required' });
    return;
  }

  console.log(`[${new Date().toISOString()}] Plan: ${prompt.substring(0, 50)}...`);

  try {
    const { getAgentPlan } = await import('./workflow/orchestrator.js');
    const result = await getAgentPlan(prompt);
    res.json(result);
  } catch (error) {
    console.error('Plan error:', error);
    res.status(500).json({ error: error instanceof Error ? error.message : 'Error' });
  }
});

// Phase 2: Build (streaming)
app.post('/api/build', async (req: Request, res: Response) => {
  const { plan } = req.body;

  if (!plan || !plan.canBuild || !plan.spec) {
    res.status(400).json({ error: 'Valid approved plan is required' });
    return;
  }

  console.log(`[${new Date().toISOString()}] Build: ${plan.spec.agentName}`);

  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Transfer-Encoding', 'chunked');

  try {
    const { streamAgentBuild } = await import('./workflow/orchestrator.js');
    for await (const chunk of streamAgentBuild(plan)) {
      res.write(JSON.stringify(chunk) + '\n');
    }
  } catch (error) {
    console.error('Build error:', error);
    res.write(JSON.stringify({ error: error instanceof Error ? error.message : 'Error' }) + '\n');
  }

  res.end();
});

// Error handler
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error('Error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

app.listen(PORT, () => {
  console.log(`\n  AgentScaffold running at http://localhost:${PORT}\n`);
});

export default app;
