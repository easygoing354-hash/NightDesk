import styles from "./Terminal.module.css";

const EXAMPLES = [
  ["MKT", "The market: indices, big ETFs, sectors, top movers"],
  ["PORT", "Your TFSA as a pie chart"],
  ["AMD DES", "AMD stock page: chart, stats, EPS, income flow"],
  ["ELF FA", "e.l.f. Beauty: financial statements"],
  ["AMD EXP", "AMD's latest earnings as a click-through presentation"],
  ["AMD CH", "AMD: five years of quarterly charts"],
  ["AMD COMP", "Compare AMD with two other stocks"],
  ["CELH PROJ", "Celsius: your own five-year price projection"],
  ["ORCL NOTES", "Oracle: your own grades and notes"],
  ["W", "Your watchlist (TSLA W adds Tesla)"],
  ["BTC", "Bitcoin (ETH for Ethereum)"],
  ["FA", "A function alone uses the current ticker"],
];

export function HomeScreen({ onOpen }: { onOpen: (command: string) => void }) {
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
              <td>
                <button className={styles.tickerButton} onClick={() => onOpen(cmd)}>
                  {cmd}
                </button>
              </td>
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
