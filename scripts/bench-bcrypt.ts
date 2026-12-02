/**
 * `npm run bench:bcrypt` — what a sign-in costs on this machine.
 *
 * bcrypt's cost factor is the only thing standing between a leaked password hash
 * and the plaintext, and it is also the only thing standing between a sign-in and
 * an instantly returning request. Both sides matter: this prints the median time
 * for a hash and for a compare at the cost the application uses, and for the
 * neighbours, so a decision to raise or lower the cost is made on a measurement
 * rather than on a blog post.
 *
 * Run it on the machine that actually serves sign-ins. A laptop is not a Vercel
 * function, and the difference is usually a factor of two.
 */
import { compare, hash } from "bcryptjs";

const COSTS = [10, 11, 12, 13];
const ROUNDS = 5;
const PASSWORD = "correct horse battery staple";

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[middle - 1] + sorted[middle]) / 2 : sorted[middle];
}

async function time<T>(work: () => Promise<T>): Promise<number> {
  const started = process.hrtime.bigint();
  await work();
  return Number(process.hrtime.bigint() - started) / 1e6;
}

async function main() {
  console.log(`bcryptjs — ${ROUNDS} runs per cost, median reported\n`);
  console.log("cost   hash (ms)   compare (ms)   sign-ins/sec (one core)");

  for (const cost of COSTS) {
    const hashed = await hash(PASSWORD, cost);
    const hashTimes: number[] = [];
    const compareTimes: number[] = [];

    for (let i = 0; i < ROUNDS; i += 1) {
      hashTimes.push(await time(() => hash(PASSWORD, cost)));
      compareTimes.push(await time(() => compare(PASSWORD, hashed)));
    }

    const verify = median(compareTimes);
    console.log(
      `${String(cost).padEnd(6)} ${median(hashTimes).toFixed(0).padStart(9)} ${verify.toFixed(0).padStart(14)} ${(1000 / verify).toFixed(1).padStart(24)}`,
    );
  }

  console.log(
    "\nA sign-in costs one compare; a provisioning costs one hash. Under about 250 ms\n" +
      "per compare, the database round trip is still the slower half of a sign-in.",
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
