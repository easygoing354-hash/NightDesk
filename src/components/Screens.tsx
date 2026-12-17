import { FUNCTIONS, type FunctionCode } from "@/lib/commands";
import styles from "./Terminal.module.css";

const LOGO = String.raw`
 _   _ ___ ____ _   _ _____ ____  _____ ____  _  __
| \ | |_ _/ ___| | | |_   _|  _ \| ____/ ___|| |/ /
|  \| || | |  _| |_| | | | | | | |  _| \___ \| ' /
| |\  || | |_| |  _  | | | | |_| | |___ ___) | . \
|_| \_|___\____|_| |_| |_| |____/|_____|____/|_|\_\
`;

const EXAMPLES = [
  ["AAPL DES", "Apple: company description"],
  ["MSFT GP", "Microsoft: price chart"],
  ["NVDA", "A ticker alone opens DES"],
  ["FA", "A function alone uses the current ticker"],
  ["HELP", "Every command"],
];

export function HomeScreen() {
  return (
    <div className={styles.screen}>
      <pre className={styles.logo} aria-label="NightDesk">
        {LOGO}
      </pre>
      <p className={styles.tagline}>Stock research terminal</p>

      <h2 className={styles.sectionTitle}>Getting started</h2>
      <p>
        Type in the command bar above and press <kbd>Enter</kbd>. Commands are{" "}
        <span className={styles.accent}>TICKER FUNCTION</span>.
      </p>
      <table className={styles.table}>
        <tbody>
          {EXAMPLES.map(([cmd, what]) => (
            <tr key={cmd}>
              <td className={styles.accent}>{cmd}</td>
              <td>{what}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h2 className={styles.sectionTitle}>Keys</h2>
      <table className={styles.table}>
        <tbody>
          <tr>
            <td className={styles.accent}>Enter</td>
            <td>Run the command</td>
          </tr>
          <tr>
            <td className={styles.accent}>↑ / ↓</td>
            <td>Previous commands</td>
          </tr>
          <tr>
            <td className={styles.accent}>Esc</td>
            <td>Clear the command bar</td>
          </tr>
          <tr>
            <td className={styles.accent}>Any key</td>
            <td>Jumps to the command bar</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

export function HelpScreen() {
  const functions = Object.values(FUNCTIONS);
  return (
    <div className={styles.screen}>
      <h2 className={styles.sectionTitle}>Functions</h2>
      <table className={styles.table}>
        <thead>
          <tr>
            <th>Code</th>
            <th>Name</th>
            <th>What it shows</th>
            <th>Example</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {functions.map((f) => (
            <tr key={f.code}>
              <td className={styles.accent}>{f.code}</td>
              <td>{f.name}</td>
              <td>{f.description}</td>
              <td className={styles.dim}>
                {f.needsTicker ? `AAPL ${f.code}` : f.code}
              </td>
              <td className={f.phase === 0 ? styles.up : styles.dim}>
                {f.phase === 0 ? "LIVE" : `PHASE ${f.phase}`}
              </td>
            </tr>
          ))}
          <tr>
            <td className={styles.accent}>HOME</td>
            <td>Home</td>
            <td>Back to the start screen</td>
            <td className={styles.dim}>HOME</td>
            <td className={styles.up}>LIVE</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

export function ComingSoonScreen({
  fn,
  ticker,
}: {
  fn: FunctionCode;
  ticker: string | null;
}) {
  const info = FUNCTIONS[fn];
  return (
    <div className={styles.screen}>
      <h2 className={styles.sectionTitle}>
        {ticker ? `${ticker} · ` : ""}
        {info.code} · {info.name}
      </h2>
      <div className={styles.comingSoon}>
        <p className={styles.accent}>Under construction</p>
        <p>{info.description}.</p>
        <p className={styles.dim}>Arrives in roadmap phase {info.phase}.</p>
      </div>
    </div>
  );
}
