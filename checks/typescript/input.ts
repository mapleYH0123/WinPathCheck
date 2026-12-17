import { greet } from "./greet.js";

const result: string = greet("世界");
if (result !== "Hello, 世界") throw new Error("Unexpected output");
