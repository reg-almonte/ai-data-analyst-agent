export interface SampleDataset {
  id: string;
  label: string;
  tableName: string;
  description: string;
  starterQuestions: string[];
  csv: string;
}

export const SAMPLE_DATASETS: SampleDataset[] = [
  {
    id: "ecommerce",
    label: "E-Commerce Sales",
    tableName: "ecommerce_sales",
    description: "Monthly orders across regions, categories, discounts, and revenue.",
    starterQuestions: [
      "What is the total revenue and average order value by region?",
      "Plot monthly revenue trends across 2025 as a line chart.",
      "Which product category has the highest profit margin?",
      "Use Python to compute the correlation between discount_pct and profit.",
    ],
    csv: `order_id,order_date,region,category,units,unit_price,discount_pct,revenue,profit
1001,2025-01-05,North America,Electronics,4,299.00,0.05,1136.20,284.05
1002,2025-01-12,Europe,Home Office,6,145.00,0.10,783.00,219.24
1003,2025-01-19,Asia Pacific,Accessories,12,42.00,0.00,504.00,191.52
1004,2025-02-03,North America,Software,8,120.00,0.00,960.00,672.00
1005,2025-02-14,Europe,Electronics,5,340.00,0.15,1445.00,260.10
1006,2025-02-22,Latin America,Accessories,10,38.00,0.05,361.00,126.35
1007,2025-03-04,Asia Pacific,Electronics,7,310.00,0.10,1953.00,449.19
1008,2025-03-15,North America,Home Office,9,160.00,0.05,1368.00,410.40
1009,2025-03-27,Europe,Software,11,120.00,0.05,1254.00,852.72
1010,2025-04-06,North America,Electronics,6,325.00,0.20,1560.00,234.00
1011,2025-04-18,Asia Pacific,Home Office,8,155.00,0.05,1178.00,341.62
1012,2025-04-25,Latin America,Software,5,120.00,0.10,540.00,345.60
1013,2025-05-02,Europe,Accessories,15,45.00,0.00,675.00,263.25
1014,2025-05-14,North America,Software,14,125.00,0.00,1750.00,1242.50
1015,2025-05-26,Asia Pacific,Electronics,9,290.00,0.12,2296.80,482.33
1016,2025-06-08,Europe,Home Office,7,170.00,0.08,1094.80,317.49
1017,2025-06-19,North America,Accessories,18,40.00,0.05,684.00,246.24
1018,2025-06-28,Latin America,Electronics,4,315.00,0.15,1071.00,182.07`,
  },
  {
    id: "saas",
    label: "SaaS Metrics",
    tableName: "saas_metrics",
    description: "Monthly MRR, churn, CAC, and active accounts by subscription tier.",
    starterQuestions: [
      "Compare total MRR and average churn rate by plan tier.",
      "Show monthly MRR growth for Enterprise vs Pro as a chart.",
      "Which tier has the best LTV-to-CAC ratio?",
      "Run a Python statistical summary of churn_rate and arpu.",
    ],
    csv: `month,plan_tier,active_accounts,new_accounts,churned_accounts,mrr_usd,cac_usd,churn_rate
2025-01,Starter,420,45,21,12180,180,0.050
2025-01,Pro,185,22,6,18315,420,0.032
2025-01,Enterprise,38,4,1,19000,1850,0.026
2025-02,Starter,441,48,27,12789,185,0.061
2025-02,Pro,201,25,9,19899,410,0.045
2025-02,Enterprise,41,4,1,20500,1800,0.024
2025-03,Starter,460,52,33,13340,190,0.072
2025-03,Pro,218,24,7,21582,405,0.032
2025-03,Enterprise,45,5,1,22500,1780,0.022
2025-04,Starter,475,49,34,13775,188,0.072
2025-04,Pro,236,26,8,23364,398,0.034
2025-04,Enterprise,49,5,1,24500,1750,0.020
2025-05,Starter,492,51,34,14268,182,0.069
2025-05,Pro,255,28,9,25245,390,0.035
2025-05,Enterprise,54,6,1,27000,1720,0.019
2025-06,Starter,510,55,37,14790,179,0.073
2025-06,Pro,278,31,8,27522,385,0.029
2025-06,Enterprise,60,7,1,30000,1690,0.017`,
  },
];
