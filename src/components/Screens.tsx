import { FUNCTIONS } from "@/lib/commands";
import styles from "./Terminal.module.css";

const EXAMPLES = [
  ["AAPL DES", "Apple: company description"],
  ["MSFT GP", "Microsoft: price chart"],
  ["NVDA FA", "Nvidia: five years of financial statements"],
  ["TSLA CN", "Tesla: latest news"],
  ["W", "Your watchlist (AMZN W adds Amazon)"],
  ["META", "A ticker alone opens DES"],
  ["FA", "A function alone uses the current ticker"],
  ["HELP", "Every command"],
];

export function HomeScreen() {
  return (
    <div className={styles.screen}>
      <h1 className={styles.logo}>NIGHTDESK</h1>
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
            </tr>
          ))}
          <tr>
            <td className={styles.accent}>HOME</td>
            <td>Home</td>
            <td>Back to the start screen</td>
            <td className={styles.dim}>HOME</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}
