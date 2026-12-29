import { describe, expect, it } from "vitest";
import {
  acquisitionsByYear,
  buildFinancials,
  buildStatements,
  buildQuarterSeries,
  trailingTwelveMonths,
  type SecCompanyFacts,
  type SecFact,
} from "./financials";

const year = (y: number, val: number, extra: Partial<SecFact> = {}): SecFact => ({
  start: `${y - 1}-10-01`,
  end: `${y}-09-30`,
  val,
  form: "10-K",
  filed: `${y}-11-01`,
  ...extra,
});

const facts: SecCompanyFacts = {
  cik: 1,
  entityName: "Test Corp",
  facts: {
    "us-gaap": {
      // Tag changed between years: the newer tag fills the later years.
      Revenues: { units: { USD: [year(2022, 100), year(2023, 120)] } },
      RevenueFromContractWithCustomerExcludingAssessedTax: {
        units: { USD: [year(2024, 150), year(2023, 999, { filed: "2020-01-01" })] },
      },
      CostOfRevenue: { units: { USD: [year(2022, 60), year(2023, 70), year(2024, 90)] } },
      NetIncomeLoss: {
        units: {
          USD: [
            year(2022, 10),
            year(2023, 12),
            year(2024, 15),
            // A corrected number filed later wins.
            year(2024, 16, { filed: "2025-11-01" }),
            // Quarterly numbers and 10-Q filings are ignored.
            { start: "2024-07-01", end: "2024-09-30", val: 4, form: "10-K", filed: "2024-11-01" },
            { start: "2024-10-01", end: "2025-03-31", val: 9, form: "10-Q", filed: "2025-05-01" },
          ],
        },
      },
      Assets: {
        units: { USD: [{ end: "2024-09-30", val: 500, form: "10-K", filed: "2024-11-01" }] },
      },
      NetCashProvidedByUsedInOperatingActivities: { units: { USD: [year(2024, 30)] } },
      // A 10-for-1 split in 2024: the 2024 report restates 2023, but 2022 is
      // only in the 2023 report, before the split.
      EarningsPerShareDiluted: {
        units: {
          "USD/shares": [
            year(2022, 4, { filed: "2023-11-01" }),
            year(2023, 5, { filed: "2023-11-01" }),
            year(2023, 0.5, { filed: "2024-11-01" }),
            year(2024, 0.6, { filed: "2024-11-01" }),
          ],
        },
      },
      PaymentsToAcquirePropertyPlantAndEquipment: { units: { USD: [year(2024, 8)] } },
    },
  },
};

describe("buildFinancials", () => {
  const data = buildFinancials("TEST", facts)!;
  const row = (section: string, label: string) =>
    data.sections.find((s) => s.title === section)!.rows.find((r) => r.label === label)!;

  it("finds the fiscal years, oldest first", () => {
    expect(data.years.map((y) => y.label)).toEqual(["FY2022", "FY2023", "FY2024"]);
  });

  it("uses the first tag that has a number for each year", () => {
    expect(row("Income statement", "Revenue").values).toEqual([100, 120, 150]);
  });

  it("keeps full years from annual reports, latest filing first", () => {
    expect(row("Income statement", "Net income").values).toEqual([10, 12, 16]);
  });

  it("works out gross profit, margins and growth", () => {
    expect(row("Income statement", "Gross profit").values).toEqual([40, 50, 60]);
    expect(row("Margins", "Gross margin").values).toEqual([40, (50 / 120) * 100, 40]);
    expect(row("Margins", "Revenue growth").values[1]).toBeCloseTo(20);
  });

  it("shows money spent as negative and works out free cash flow", () => {
    expect(row("Cash flow", "Capital spending").values).toEqual([null, null, -8]);
    expect(row("Cash flow", "Free cash flow").values).toEqual([null, null, 22]);
  });

  it("adjusts per-share numbers for stock splits", () => {
    const eps = row("Income statement", "EPS (diluted)").values;
    expect(eps[0]).toBeCloseTo(0.4);
    expect(eps.slice(1)).toEqual([0.5, 0.6]);
  });

  it("reads balance sheet numbers at the year end", () => {
    expect(row("Balance sheet", "Total assets").values).toEqual([null, null, 500]);
  });

  it("leaves out rows with no numbers at all", () => {
    expect(data.sections.find((s) => s.title === "Income statement")!.rows.map((r) => r.label)).not.toContain(
      "Research & development",
    );
  });

  it("returns null when there are no annual reports", () => {
    expect(buildFinancials("NONE", { cik: 2, entityName: "None", facts: {} })).toBeNull();
  });
});

describe("quarterly statements", () => {
  // Fiscal year ends in December. Quarters are reported directly in 10-Qs,
  // cash flow only "year to date", and the fourth quarter only as the full year.
  const q = (start: string, end: string, val: number, form = "10-Q", filed = "2025-01-01"): SecFact => ({
    start,
    end,
    val,
    form,
    filed,
  });
  const quarterly: SecCompanyFacts = {
    cik: 2,
    entityName: "Quarter Corp",
    facts: {
      "us-gaap": {
        Revenues: {
          units: {
            USD: [
              q("2024-01-01", "2024-03-31", 100),
              q("2024-04-01", "2024-06-30", 110),
              q("2024-01-01", "2024-06-30", 210),
              q("2024-07-01", "2024-09-30", 120),
              q("2024-01-01", "2024-09-30", 330),
              q("2024-01-01", "2024-12-31", 460, "10-K", "2025-02-01"),
              q("2025-01-01", "2025-03-31", 150, "10-Q", "2025-05-01"),
            ],
          },
        },
        NetCashProvidedByUsedInOperatingActivities: {
          units: {
            USD: [
              q("2024-01-01", "2024-03-31", 10),
              q("2024-01-01", "2024-06-30", 25),
              q("2024-01-01", "2024-09-30", 45),
              q("2024-01-01", "2024-12-31", 70, "10-K", "2025-02-01"),
            ],
          },
        },
        Assets: {
          units: { USD: [{ end: "2024-12-31", val: 900, form: "10-K", filed: "2025-02-01" }] },
        },
      },
    },
  };

  it("works out each quarter, including the fourth", () => {
    const d = buildFinancials("QTR", quarterly, "quarterly")!;
    expect(d.period).toBe("quarterly");
    expect(d.years.map((y) => y.label)).toEqual([
      "Q1 FY2024",
      "Q2 FY2024",
      "Q3 FY2024",
      "Q4 FY2024",
      "Q1 FY2025",
    ]);
    const row = (label: string) =>
      d.sections.flatMap((s) => s.rows).find((r) => r.label === label)!.values;
    // Q4 = full year 460 − nine months 330.
    expect(row("Revenue")).toEqual([100, 110, 120, 130, 150]);
    // Cash flow: each quarter is year-to-date minus the period before.
    expect(row("Operating cash flow")).toEqual([10, 15, 20, 25, null]);
    // Balances are the number on the quarter's last day.
    expect(row("Total assets")).toEqual([null, null, null, 900, null]);
    // Growth compares with the same quarter a year before.
    expect(row("Revenue growth (vs year before)")).toEqual([null, null, null, null, 50]);
  });
});

describe("acquisitions by year", () => {
  it("uses each year's longest reported stretch, even when quarters are missing", () => {
    const fact = (start: string, end: string, val: number, form = "10-Q"): SecFact => ({
      start,
      end,
      val,
      form,
      filed: `${end.slice(0, 4)}-12-30`,
    });
    const d: SecCompanyFacts = {
      cik: 3,
      entityName: "Buyer Inc",
      facts: {
        "us-gaap": {
          NetIncomeLoss: {
            units: { USD: [fact("2023-01-01", "2023-12-31", 5, "10-K"), fact("2024-01-01", "2024-12-31", 6, "10-K")] },
          },
          PaymentsToAcquireBusinessesNetOfCashAcquired: {
            units: {
              USD: [
                // Only "year to date" numbers: six and nine months, then the full year.
                fact("2024-01-01", "2024-06-30", 1700),
                fact("2024-01-01", "2024-09-30", 1700),
                fact("2024-01-01", "2024-12-31", 1900, "10-K"),
                fact("2025-01-01", "2025-06-30", 129),
              ],
            },
          },
        },
      },
    };
    expect(acquisitionsByYear(d)).toEqual([
      { label: "FY2024", value: 1900, partial: false },
      { label: "FY2025 so far", value: 129, partial: true },
    ]);
  });
});

describe("trailingTwelveMonths", () => {
  const quarter = (start: string, end: string, val: number, form = "10-Q"): SecFact => ({
    start,
    end,
    val,
    form,
    filed: end.replace(/-(\d\d)$/, "-28"),
  });

  it("adds up the last four quarters, working out Q4 from the full year", () => {
    const q: SecCompanyFacts = {
      cik: 1,
      entityName: "Quarterly Co",
      facts: {
        "us-gaap": {
          Revenues: {
            units: {
              USD: [
                quarter("2025-01-01", "2025-03-31", 10),
                quarter("2025-04-01", "2025-06-30", 11),
                quarter("2025-07-01", "2025-09-30", 12),
                quarter("2025-01-01", "2025-09-30", 33),
                quarter("2025-01-01", "2025-12-31", 46, "10-K"),
                quarter("2026-01-01", "2026-03-31", 14),
              ],
            },
          },
          NetIncomeLoss: {
            units: {
              USD: [
                quarter("2025-01-01", "2025-03-31", 1),
                quarter("2025-04-01", "2025-06-30", 2),
                quarter("2025-07-01", "2025-09-30", 3),
                quarter("2025-01-01", "2025-09-30", 6),
                quarter("2025-01-01", "2025-12-31", 10, "10-K"),
                quarter("2026-01-01", "2026-03-31", 5),
              ],
            },
          },
        },
      },
    };
    // Q2 + Q3 + Q4 (46 − 33) + Q1 of the next year.
    expect(trailingTwelveMonths(q)).toEqual({ revenue: 11 + 12 + 13 + 14, netIncome: 2 + 3 + 4 + 5, through: "Q1 FY2026",
      end: "2026-03-31",
      dilutedShares: null,
      quarters: [
        { end: "2025-06-30", revenue: 11, eps: null, netIncome: 2 },
        { end: "2025-09-30", revenue: 12, eps: null, netIncome: 3 },
        { end: "2025-12-31", revenue: 13, eps: null, netIncome: 4 },
        { end: "2026-03-31", revenue: 14, eps: null, netIncome: 5 },
      ],
    });
  });

  it("uses what's left for common shareholders when there's preferred stock", () => {
    // Celsius's filed numbers, in thousands, for the year to September 30, 2026.
    const quarters = (all: number[][]) => ({
      units: {
        USD: [
          quarter("2025-01-01", "2025-09-30", all[0][0]),
          quarter("2025-01-01", "2025-12-31", all[0][1], "10-K"),
          quarter("2026-01-01", "2026-03-31", all[1][0]),
          quarter("2026-04-01", "2026-06-30", all[1][1]),
          quarter("2026-07-01", "2026-09-30", all[1][2]),
        ],
      },
    });
    const celsius: SecCompanyFacts = {
      cik: 1,
      entityName: "Celsius",
      facts: {
        "us-gaap": {
          Revenues: quarters([[100, 200], [100, 100, 100]]),
          NetIncomeLoss: quarters([[0, 24_739], [110_099, 55_293, 126_956]]),
          NetIncomeLossAvailableToCommonStockholdersBasic: quarters([[54_699, 63_837], [85_080, 36_421, 99_534]]),
        },
      },
    };
    expect(trailingTwelveMonths(celsius)?.netIncome).toBe(9_138 + 85_080 + 36_421 + 99_534);
  });

  it("uses net income for quarters before the preferred stock existed, and ignores old filings", () => {
    const usd = (...list: SecFact[]) => ({ units: { USD: list } });
    const ends = [
      ["2025-04-01", "2025-06-30"],
      ["2025-07-01", "2025-09-30"],
      ["2025-10-01", "2025-12-31"],
      ["2026-01-01", "2026-03-31"],
    ];
    const company = (common: SecFact): SecCompanyFacts => ({
      cik: 1,
      entityName: "Co",
      facts: {
        "us-gaap": {
          Revenues: usd(...ends.map(([a, b]) => quarter(a, b, 50))),
          NetIncomeLoss: usd(...ends.map(([a, b]) => quarter(a, b, 10))),
          NetIncomeLossAvailableToCommonStockholdersBasic: usd(common),
        },
      },
    });
    expect(trailingTwelveMonths(company(quarter("2026-01-01", "2026-03-31", 7)))?.netIncome).toBe(37);
    expect(trailingTwelveMonths(company(quarter("2016-01-01", "2016-03-31", 7)))?.netIncome).toBe(40);
  });

  it("works out a quarter whose year and nine months are under different revenue tags", () => {
    // Applied Digital's filed numbers, in thousands, for the year to August 31, 2026.
    const q = (start: string, end: string, val: number, filed: string, form = "10-Q"): SecFact => ({ start, end, val, form, filed });
    const applied: SecCompanyFacts = {
      cik: 1,
      entityName: "Applied Digital",
      facts: {
        "us-gaap": {
          Revenues: {
            units: {
              USD: [
                q("2025-06-01", "2026-05-31", 611_311, "2026-07-29", "10-K"),
                q("2026-06-01", "2026-08-31", 341_875, "2026-10-07"),
              ],
            },
          },
          RevenueFromContractWithCustomerExcludingAssessedTax: {
            units: {
              USD: [
                q("2025-09-01", "2025-11-30", 126_589, "2026-01-08"),
                q("2025-12-01", "2026-02-28", 126_637, "2026-04-08"),
                q("2025-06-01", "2026-02-28", 352_562, "2026-04-08"),
                // Leaves out leases: the total under Revenues wins.
                q("2026-06-01", "2026-08-31", 262_755, "2026-10-07"),
              ],
            },
          },
          NetIncomeLossAvailableToCommonStockholdersBasic: {
            units: {
              USD: [
                q("2025-09-01", "2025-11-30", -19_082, "2026-01-08"),
                q("2025-12-01", "2026-02-28", -100_861, "2026-04-08"),
                q("2025-06-01", "2026-02-28", -138_547, "2026-04-08"),
                q("2025-06-01", "2026-05-31", -250_263, "2026-07-29", "10-K"),
                q("2026-06-01", "2026-08-31", -237_082, "2026-10-07"),
              ],
            },
          },
          NetIncomeLoss: { units: { USD: [q("2026-06-01", "2026-08-31", -184_055, "2026-10-07")] } },
          ProfitLoss: {
            units: {
              USD: [
                q("2025-06-01", "2026-02-28", -101_932, "2026-04-08"),
                q("2025-06-01", "2026-05-31", -184_339, "2026-07-29", "10-K"),
              ],
            },
          },
        },
      },
    };
    const ttm = trailingTwelveMonths(applied);
    expect(ttm?.end).toBe("2026-08-31");
    expect(ttm?.quarters.map((x) => x.revenue)).toEqual([126_589, 126_637, 611_311 - 352_562, 341_875]);
    expect(ttm?.netIncome).toBe(-19_082 - 100_861 - (250_263 - 138_547) - 237_082);
  });

  it("reads share counts filed in millions, using the filing's cover page", () => {
    // McDonald's: 708.3 (million) diluted, 705,784,744 outstanding on the cover.
    const mcd = (cover: number): SecCompanyFacts => ({
      cik: 1,
      entityName: "McDonald's",
      facts: {
        dei: {
          EntityCommonStockSharesOutstanding: {
            units: { shares: [{ end: "2024-10-31", val: cover, form: "10-K", filed: "2024-11-01" }] },
          },
        },
        "us-gaap": {
          Revenues: { units: { USD: [year(2024, 150)] } },
          NetIncomeLoss: { units: { USD: [year(2024, 16)] } },
          WeightedAverageNumberOfDilutedSharesOutstanding: { units: { shares: [year(2024, 708.3)] } },
        },
      },
    });
    expect(trailingTwelveMonths(mcd(705_784_744))?.dilutedShares).toBe(708_300_000);
    // A cover count of the same size: nothing to correct.
    expect(trailingTwelveMonths(mcd(705))?.dilutedShares).toBe(708.3);
  });

  it("falls back to the latest full year", () => {
    expect(trailingTwelveMonths(facts)).toMatchObject({ revenue: 150, netIncome: 16, through: "FY2024", end: "2024-09-30", quarters: [] });
  });
});

describe("buildStatements", () => {
  const bal = (val: number, y = 2024) => ({ end: `${y}-09-30`, val, form: "10-K", filed: `${y}-11-01` });
  const withBalance: SecCompanyFacts = {
    ...facts,
    facts: {
      "us-gaap": {
        ...facts.facts["us-gaap"],
        AssetsCurrent: { units: { USD: [bal(200)] } },
        CashAndCashEquivalentsAtCarryingValue: { units: { USD: [bal(80)] } },
        AccountsReceivableNetCurrent: { units: { USD: [bal(50)] } },
        Goodwill: { units: { USD: [bal(100)] } },
        LiabilitiesAndStockholdersEquity: { units: { USD: [bal(500)] } },
        StockholdersEquity: { units: { USD: [bal(300)] } },
        RetainedEarningsAccumulatedDeficit: { units: { USD: [bal(250)] } },
      },
    },
  };
  const data = buildStatements("TEST", withBalance)!;
  const row = (key: string, label: string) =>
    data.statements
      .find((s) => s.key === key)!
      .groups.flatMap((g) => g.rows)
      .find((r) => r.label === label);

  it("lays out the income statement with changes against the year before", () => {
    expect(row("income", "Total revenue")!.values).toEqual([100, 120, 150]);
    expect(row("income", "Total revenue")!.changes).toEqual([null, 20, 25]);
    expect(row("income", "Gross profit")!.values).toEqual([40, 50, 60]);
  });

  it("works out the 'other' lines so the totals add up", () => {
    expect(row("balance", "Oth. current assets")!.values).toEqual([null, null, 70]);
    expect(row("balance", "Other assets")!.values).toEqual([null, null, 200]);
    expect(row("balance", "Total liabilities")!.values).toEqual([null, null, 200]);
    expect(row("balance", "Other equity")!.values).toEqual([null, null, 50]);
  });

  it("works out free cash flow and leaves out empty lines", () => {
    expect(row("cash", "Free cash flow")!.values).toEqual([null, null, 22]);
    expect(row("balance", "Inventory")).toBeUndefined();
  });

  it("names the groups like the statements do", () => {
    expect(data.statements.find((s) => s.key === "balance")!.groups.map((g) => g.title)).toEqual([
      "Assets",
      "Liabilities/Equity",
      "Other",
    ]);
  });
});

describe("SG&A from its two parts", () => {
  const sga = (generalAndAdmin: number) => {
    const data = buildStatements("TEST", {
      ...facts,
      facts: {
        "us-gaap": {
          ...facts.facts["us-gaap"],
          OperatingExpenses: { units: { USD: [year(2024, 30)] } },
          SellingAndMarketingExpense: { units: { USD: [year(2024, 10)] } },
          GeneralAndAdministrativeExpense: { units: { USD: [year(2024, generalAndAdmin)] } },
        },
      },
    })!;
    return data.statements[0].groups.flatMap((g) => g.rows).find((r) => r.label === "SG&A")?.values.at(-1);
  };

  it("adds selling and general costs", () => {
    expect(sga(20)).toBe(30);
  });

  it("doesn't count a relabelled total twice", () => {
    // G&A refiled as the whole 30 of operating cost: 10 + 30 would be more than the total.
    expect(sga(30)).toBeUndefined();
  });
});

describe("a fourth quarter's share count and EPS", () => {
  const row = (start: string, end: string, val: number) => ({ start, end, val, form: end.endsWith("06-30") ? "10-K" : "10-Q", filed: end });
  // IREN's year to June 2026, in millions: a loss-making year with fast-growing shares.
  const facts = {
    cik: 1,
    entityName: "Test",
    facts: {
      "us-gaap": {
        NetIncomeLoss: { units: { USD: [row("2025-07-01", "2026-03-31", -20), row("2026-01-01", "2026-03-31", -10), row("2025-07-01", "2026-06-30", -704)] } },
        EarningsPerShareDiluted: { units: { "USD/shares": [row("2025-07-01", "2026-03-31", -0.07), row("2026-01-01", "2026-03-31", -0.03), row("2025-07-01", "2026-06-30", -2.23)] } },
        WeightedAverageNumberOfDilutedSharesOutstanding: { units: { shares: [row("2025-07-01", "2026-03-31", 300), row("2026-01-01", "2026-03-31", 330), row("2025-07-01", "2026-06-30", 315)] } },
      },
    },
  } as Parameters<typeof buildQuarterSeries>[0];

  it("divides the quarter's loss by the quarter's shares when the count moved", () => {
    const q = buildQuarterSeries(facts)!;
    expect(q.series.shares.at(-1)).toBe(4 * 315 - 3 * 300);
    expect(q.series.eps.at(-1)).toBeCloseTo(-684 / 360);
  });

  /** The last quarter from [nine months, third quarter, full year] of each figure, in millions. */
  const lastQuarter = (tags: Record<string, [number, number, number]>) => {
    const units: Record<string, string> = { EarningsPerShareDiluted: "USD/shares", NetIncomeLoss: "USD", NetIncomeLossAvailableToCommonStockholdersBasic: "USD" };
    const gaap = Object.entries(tags).map(([tag, [nine, third, year]]) => [
      tag,
      { units: { [units[tag] ?? "shares"]: [row("2025-07-01", "2026-03-31", nine), row("2026-01-01", "2026-03-31", third), row("2025-07-01", "2026-06-30", year)] } },
    ]);
    const { series } = buildQuarterSeries({ cik: 1, entityName: "Test", facts: { "us-gaap": Object.fromEntries(gaap) } } as Parameters<typeof buildQuarterSeries>[0])!;
    return { eps: series.eps.at(-1)!, shares: series.shares.at(-1)! };
  };

  it("believes a jump in shares that the basic count shows too (Rivian's IPO)", () => {
    const q = lastQuarter({
      NetIncomeLoss: [-2227, -1233, -4688],
      EarningsPerShareDiluted: [-22.05, -12.21, -22.98],
      WeightedAverageNumberOfSharesOutstandingBasic: [101, 101, 204],
      WeightedAverageNumberOfDilutedSharesOutstanding: [101, 101, 204],
    });
    expect(q.shares).toBe(513);
    expect(q.eps).toBeCloseTo(-2461 / 513);
  });

  it("never works out EPS from diluted shares below the basic count (Broadcom FY2022)", () => {
    const q = lastQuarter({
      NetIncomeLoss: [8136, 3074, 11495],
      EarningsPerShareDiluted: [1.87, 0.715, 2.653],
      WeightedAverageNumberOfSharesOutstandingBasic: [4060, 4040, 4074],
      WeightedAverageNumberOfDilutedSharesOutstanding: [4350, 4300, 4232],
    });
    expect(q.shares).toBe(4300);
    expect(q.eps).toBeCloseTo(2.653 - 1.87);
  });

  it("keeps an EPS the whole net income agrees with when the common figure is misfiled (Ondas)", () => {
    const q = lastQuarter({
      NetIncomeLoss: [-10.874, -4.2, -15.024],
      NetIncomeLossAvailableToCommonStockholdersBasic: [10.874, -4.2, -15.024],
      EarningsPerShareDiluted: [-0.34, -0.11, -0.44],
      WeightedAverageNumberOfSharesOutstandingBasic: [32, 37, 34],
      WeightedAverageNumberOfDilutedSharesOutstanding: [32, 37, 34],
    });
    expect(q.eps).toBeCloseTo(-0.1);
  });
});

describe("debt, restated sales and stray values", () => {
  const over = (start: string, end: string, val: number, filed = end) => ({ start, end, val, form: end.endsWith("12-31") ? "10-K" : "10-Q", filed });
  const on = (end: string, val: number) => ({ end, val, form: end.endsWith("12-31") ? "10-K" : "10-Q", filed: end });
  const usd = (list: object[]) => ({ units: { USD: list } });
  const build = (tags: Record<string, unknown>) =>
    buildQuarterSeries({
      cik: 1,
      entityName: "Test",
      facts: {
        "us-gaap": {
          NetIncomeLoss: usd([over("2026-07-01", "2026-09-30", 5), over("2026-01-01", "2026-09-30", 12), over("2026-01-01", "2026-12-31", 20)]),
          ...tags,
        },
      },
    } as unknown as Parameters<typeof buildQuarterSeries>[0])!;

  it("reads Oracle's notes as debt, and a filed total without counting the short-term part twice", () => {
    const oracle = build({ LongTermNotesAndLoans: usd([on("2026-12-31", 125)]), NotesPayableCurrent: usd([on("2026-12-31", 10)]) }).series;
    expect([oracle.debtLong.at(-1), oracle.debtCurrent.at(-1)]).toEqual([125, 10]);
    const total = build({ DebtInstrumentCarryingAmount: usd([on("2026-12-31", 47)]), DebtCurrent: usd([on("2026-12-31", 7)]) }).series;
    expect([total.debtLong.at(-1), total.debtCurrent.at(-1)]).toEqual([47, null]);
  });

  it("never shows negative sales when only the full year was restated", () => {
    const s = build({
      RevenueFromContractWithCustomerExcludingAssessedTax: usd([over("2026-01-01", "2026-09-30", 177), over("2026-01-01", "2026-12-31", 144, "2027-02-01")]),
      Revenues: usd([over("2026-01-01", "2026-12-31", 228, "2028-02-01")]),
    }).series;
    expect(s.revenue.at(-1)).toBe(228 - 177);
  });

  it("doesn't take the full year's sales for the last quarter's (Oracle FY2022)", () => {
    const s = build({
      Revenues: usd([over("2026-10-01", "2026-12-31", 42.44), over("2026-01-01", "2026-12-31", 42.44)]),
      RevenueFromContractWithCustomerExcludingAssessedTax: usd([over("2026-01-01", "2026-09-30", 30.6), over("2026-01-01", "2026-12-31", 42.44)]),
    }).series;
    expect(s.revenue.at(-1)).toBeCloseTo(11.84);
  });

  it("ignores a stray value without a start date in capital spending (IREN)", () => {
    const s = build({
      PaymentsToAcquirePropertyPlantAndEquipment: usd([over("2026-01-01", "2026-09-30", 100), over("2026-01-01", "2026-12-31", 139), on("2027-01-02", 411)]),
    }).series;
    expect(s.capex.at(-1)).toBe(39);
  });
});
