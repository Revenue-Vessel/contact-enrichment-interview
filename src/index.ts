import { createApp } from "./app.js";

const app = createApp();
const port = process.env.PORT ?? 3000;

app.listen(port, () => {
  console.log(`Mock provider server running on port ${port}`);
  console.log(`  Providers: http://localhost:${port}/providers/{a,b,c,d}`);
  console.log(`  Stats:     http://localhost:${port}/stats`);
  console.log(`  Reset:     POST http://localhost:${port}/reset`);
});
