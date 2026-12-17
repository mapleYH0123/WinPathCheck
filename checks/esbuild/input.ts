import { double } from "./math";

const numbers: number[] = [1, 2, 3];
if (numbers.map(double).join(",") !== "2,4,6") throw new Error("Unexpected bundle output");
