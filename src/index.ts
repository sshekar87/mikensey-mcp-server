#!/usr/bin/env node
/**
 * Mikensey MCP Server
 *
 * Provides real estate, mortgage, and proptech strategy intelligence
 * from Mike DelPrete's "Context" podcast transcripts.
 *
 * Tools:
 * - mikensey_search: Full-text search across all transcripts
 * - mikensey_list_episodes: Browse available episodes with filtering
 * - mikensey_get_episode: Read a specific episode transcript
 * - mikensey_get_benchmarks: Look up industry metrics and benchmarks
 * - mikensey_get_frameworks: Browse strategy frameworks from the podcast
 * - mikensey_get_advice: Get strategic advice for a specific business situation
 */

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import * as fs from "fs";
import * as path from "path";

// ============================================================
// Constants
// ============================================================

const CHARACTER_LIMIT = 25000;
const DEFAULT_TRANSCRIPT_DIR = path.join(
  process.env.HOME || "~",
  "Documents/CodingJourney/Mikensey/context-podcast-transcripts"
);
const TRANSCRIPT_DIR = process.env.MIKENSEY_TRANSCRIPT_DIR || DEFAULT_TRANSCRIPT_DIR;

// ============================================================
// Types
// ============================================================

interface Episode {
  id: string;
  filename: string;
  date: string;
  guest: string;
  title: string;
  content: string;
  wordCount: number;
}

interface Benchmark {
  metric: string;
  value: string;
  context: string;
  source: string;
  company: string;
  episode: string;
}

interface Framework {
  name: string;
  source: string;
  description: string;
  applicableTo: string[];
}

interface ConsultingFramework {
  id: string;
  name: string;
  type: "2x2" | "scr" | "issue_tree" | "porters" | "value_chain" | "mece";
  description: string;
  whenToUse: string;
  structure: string;
  proptech_example: string;
}

interface TwoByTwo {
  name: string;
  xAxis: { label: string; low: string; high: string };
  yAxis: { label: string; low: string; high: string };
  quadrants: Array<{
    position: "top_left" | "top_right" | "bottom_left" | "bottom_right";
    label: string;
    description: string;
    examples: string[];
  }>;
  source: string;
  insight: string;
  applicableTo: string[];
}

interface IssueTreeTemplate {
  name: string;
  rootQuestion: string;
  branches: Array<{
    branch: string;
    subBranches: string[];
    evidence: string;
  }>;
  applicableTo: string[];
}

// ============================================================
// Knowledge Base (embedded — extracted from transcript analysis)
// ============================================================

const BENCHMARKS: Benchmark[] = [
  { metric: "Mortgage Attach Rate (best-in-class)", value: "20-25%", context: "Prosperity Home Mortgage at scale with 40,000 agents. Most tech companies target this but rarely achieve it.", source: "Justin Messer", company: "Prosperity Home Mortgage", episode: "Hand-to-Hand Combat in Mortgage" },
  { metric: "Mortgage Attach Rate (industry average)", value: "5-8%", context: "Typical mortgage attach rate for brokerages without dedicated mortgage integration.", source: "Multiple guests", company: "Various", episode: "Multiple episodes" },
  { metric: "Average Cost of Origination", value: "$12,000", context: "Total cost to originate a single mortgage loan. 50% sales, 20% compliance, 30% fulfillment.", source: "Garth Graham", company: "Stratmore Group", episode: "The 7 Deadly Sins of Mortgage" },
  { metric: "Sales Cost Share of Origination", value: "50%", context: "Half of the $12K origination cost goes to LO compensation and sales support.", source: "Garth Graham", company: "Stratmore Group", episode: "The 7 Deadly Sins of Mortgage" },
  { metric: "LO Compensation Inflation", value: "$1,500/loan above inflation", context: "If LO comp tracked inflation since 2010, it would be $1,500 less per loan today.", source: "Garth Graham", company: "Stratmore Group", episode: "The 7 Deadly Sins of Mortgage" },
  { metric: "Application Pull-Through Rate", value: "50-70%", context: "Percentage of mortgage applications that actually close.", source: "Garth Graham", company: "Stratmore Group", episode: "The 7 Deadly Sins of Mortgage" },
  { metric: "Lead-to-Close Rate", value: "~10%", context: "Only about 10% of mortgage leads convert to funded loans.", source: "Garth Graham", company: "Stratmore Group", episode: "The 7 Deadly Sins of Mortgage" },
  { metric: "Marketing Cost Gap (good vs poor conversion)", value: "$1,000/loan", context: "Companies with good lead conversion spend $1,000 less per funded loan than those with poor conversion on the same lead set.", source: "Garth Graham", company: "Stratmore Group", episode: "The 7 Deadly Sins of Mortgage" },
  { metric: "Agent Count (Real Brokerage)", value: "22,000+", context: "Grew from 800 agents in 2020 to 22,000+ by late 2024.", source: "Tamir Poleg", company: "The Real Brokerage", episode: "The Agent Value Equation" },
  { metric: "Agent Growth Rate (Real, 2021)", value: "635%", context: "Year-over-year agent growth during peak expansion phase.", source: "Tamir Poleg", company: "The Real Brokerage", episode: "The Agent Value Equation" },
  { metric: "Agent-to-Employee Ratio (Real)", value: "140:1", context: "One employee per 140 agents — extreme operational efficiency.", source: "Tamir Poleg", company: "The Real Brokerage", episode: "The Agent Value Equation" },
  { metric: "Agent Profit Share (Real)", value: "60% of gross profit", context: "Real returns 60% of gross profit to agents through various programs.", source: "Tamir Poleg", company: "The Real Brokerage", episode: "The Agent Value Equation" },
  { metric: "Gross Margin (Real Brokerage)", value: "9%", context: "Thin margin offset by extreme operational efficiency.", source: "Tamir Poleg", company: "The Real Brokerage", episode: "The Agent Value Equation" },
  { metric: "Growth from Agent Equity Program (eXp)", value: "240% (2016)", context: "Agent growth the year after eXp introduced equity awards.", source: "Glenn Sanford", company: "eXp Realty", episode: "Building the Future" },
  { metric: "Agent Count (eXp)", value: "90,000+", context: "Total agents across eXp Realty's global cloud brokerage.", source: "Glenn Sanford", company: "eXp Realty", episode: "Building the Future" },
  { metric: "Annual Commission Movement", value: "$10B+", context: "Commissions moving between firms annually when agents switch brokerages.", source: "Sean Soderstrom", company: "Courted", episode: "Actual Solutions for Actual Problems" },
  { metric: "Agent Attrition Prediction Accuracy", value: "80% (4 of 5)", context: "Courted's ML model correctly identifies agents before they leave.", source: "Sean Soderstrom", company: "Courted", episode: "Actual Solutions for Actual Problems" },
  { metric: "Sales Volume Forecasting Improvement", value: "5x more accurate", context: "AI forecasting vs. traditional prior-year methods.", source: "Sean Soderstrom", company: "Courted", episode: "Actual Solutions for Actual Problems" },
  { metric: "Zillow Audience Reach", value: "65-70%", context: "Percentage of US real estate audience reached by Zillow platform.", source: "Jeremy Hofmann", company: "Zillow", episode: "Start with Strategy" },
  { metric: "Zillow Transaction Share", value: "Single-digit %", context: "Actual transaction market share vs. 65-70% audience reach.", source: "Jeremy Hofmann", company: "Zillow", episode: "Start with Strategy" },
  { metric: "MLSs in the US", value: "~530-535", context: "Total MLS organizations across the country.", source: "Gene Millman", company: "RE Colorado MLS", episode: "The MLS Breakdown" },
  { metric: "Annual Leads Sold vs Homes Purchased", value: "100M leads / 5M homes", context: "The lead economy has a 5% conversion rate. Massive inefficiency.", source: "Gene Millman", company: "RE Colorado MLS", episode: "The MLS Breakdown" },
  { metric: "Software Margins vs Mortgage Margins", value: "90-95% vs single-digit", context: "Mortgage is fundamentally not a software business — different economics.", source: "Varun Krishna", company: "Rocket Mortgage", episode: "How Do I Get You a Loan?" },
  { metric: "NPS (Orchard)", value: "70", context: "Exceptionally high Net Promoter Score indicating strong product-market fit.", source: "Court Cunningham", company: "Orchard", episode: "From Growth to Profitability" },
  { metric: "Capital Lost (Aalto)", value: "$53M", context: "Raised from Sequoia and A16Z. Company wound down after failing to achieve scale economics.", source: "Nick Narodny", company: "Aalto", episode: "What Didn't Work: Aalto" },
  { metric: "HSoA Transaction Volume", value: "240,000/year", context: "Home Services of America annual transactions across all brands.", source: "Chris Kelly", company: "Home Services of America", episode: "The Brokerage Pretzel" },
  { metric: "HSoA Total Volume", value: "$160B", context: "Home Services of America annual sales volume.", source: "Chris Kelly", company: "Home Services of America", episode: "The Brokerage Pretzel" },
];

const FRAMEWORKS: Framework[] = [
  { name: "The 3-Lever Consumer Value Model", source: "Court Cunningham (Orchard) & Varun Krishna (Rocket)", description: "Every consumer-facing innovation must deliver on at least two of: Save Money (lower costs/fees), Ease (friction removal, simplicity), and Confidence (trust, transparency, certainty). Aalto only solved 'save money' and failed because confidence was missing. Use this to evaluate any product or service offering.", applicableTo: ["agents", "mortgage", "founders"] },
  { name: "The Brokerage Pretzel", source: "Chris Kelly (Home Services of America)", description: "The trap of trying to serve too many agent types, customer segments, and service offerings without clear positioning. Companies that win — eXp (pure-play cloud), Prosperity (pure-play purchase lending) — pick a lane and defend it. Before adding any new service, ask: does this clarify or complicate our positioning?", applicableTo: ["agents", "founders"] },
  { name: "The Agent Value Equation", source: "Tamir Poleg (Real Brokerage)", description: "Agent attraction = Quick Payment + Simplified Operations + Business Control + Community. Real returns 60% of gross profit through these four channels. Test your own equation: where are you weakest?", applicableTo: ["agents", "founders"] },
  { name: "The Zombie Effect", source: "Justin Messer (Prosperity Home Mortgage)", description: "When an agent leaves your brokerage, they become a vocal advocate for your mortgage business at their new firm. Build relationships with agents, not offices — every departure is a potential expansion vector.", applicableTo: ["mortgage", "agents"] },
  { name: "W-H-Y (Mortgage Sales Framework)", source: "Garth Graham (Stratmore Group)", description: "The biggest mortgage sales differentiator isn't speed-to-lead (that's table stakes). It's understanding WHY the consumer is buying — bigger house for a new baby, closer to work, downsizing. Worth $1,000+ per funded loan in marketing cost savings.", applicableTo: ["mortgage"] },
  { name: "Hand-to-Hand Combat", source: "Justin Messer (Prosperity Home Mortgage)", description: "In purchase lending, there is no substitute for being physically present with agents. Personal relationships, understanding their specific market challenges, and being available when deals go sideways creates 20-25% attach rates vs. the 5-8% industry average.", applicableTo: ["mortgage"] },
  { name: "Audience Reach ≠ Transaction Power", source: "Jeremy Hofmann (Zillow)", description: "Zillow reaches 65-70% of consumers but captures single-digit transaction share. Awareness doesn't convert to revenue without a complete transaction experience. The gap is where strategic investment should focus.", applicableTo: ["founders"] },
  { name: "Agent Persona Segmentation", source: "Orly Ripmaster", description: "There are ~8 distinct agent personas from 'concierge level' (relationship-focused, high CAC, sticky) to high-volume transactional. One-size-fits-all platforms fail. Match your offering to the persona you want to serve.", applicableTo: ["agents", "founders"] },
  { name: "Different AND Better", source: "Nick Narodny (Aalto)", description: "Innovation alone ('different') fails in real estate. You must be clearly different AND credibly better on dimensions consumers care about. Aalto was different (off-market, lower cost) but not better on trust/certainty.", applicableTo: ["founders"] },
  { name: "The Consultative Sales Model", source: "Garth Graham (Stratmore Group)", description: "Four steps: (1) Consult — ask open-ended questions, (2) Clarify — narrow down what they're doing, (3) Compare — trade information, present options, (4) Close — take action. Works for humans and AI agents alike.", applicableTo: ["mortgage", "agents"] },
];

// ============================================================
// McKinsey Consulting Frameworks (the "Mikensey" toolkit)
// ============================================================

const CONSULTING_FRAMEWORKS: ConsultingFramework[] = [
  {
    id: "2x2",
    name: "2×2 Matrix",
    type: "2x2",
    description: "A four-quadrant positioning matrix that plots two critical dimensions against each other to reveal strategic options, competitive positioning, or priority decisions.",
    whenToUse: "When you need to compare options across two dimensions, position competitors, prioritize investments, or make trade-off decisions. The power is in forcing a choice of which two dimensions matter most.",
    structure: `AXES: Choose two dimensions that create meaningful tension (e.g., Growth vs. Profitability, Digital Maturity vs. Agent Dependence).\nQUADRANTS: Label each quadrant with a strategic archetype.\nPLOT: Place companies, strategies, or options in quadrants with evidence.\nINSIGHT: The 'so what' — what does the positioning reveal about where to play?`,
    proptech_example: "Plot brokerages on 'Agent Autonomy' (low→high) vs. 'Tech Investment' (low→high). eXp = high autonomy / high tech. Traditional franchise = low autonomy / low tech. Compass = low autonomy / high tech. This reveals that high-autonomy + high-tech is the growth quadrant."
  },
  {
    id: "scr",
    name: "Situation-Complication-Resolution (SCR)",
    type: "scr",
    description: "The classic McKinsey communication structure. Start with the agreed-upon situation (facts everyone accepts), introduce the complication (the problem or change that demands action), then present the resolution (your recommendation).",
    whenToUse: "When presenting strategic advice, writing memos, or structuring any recommendation. SCR ensures your audience follows your logic and arrives at your conclusion feeling it's inevitable.",
    structure: `SITUATION: 2-3 sentences of undeniable facts about the current state. No opinion — just what everyone agrees is true.\nCOMPLICATION: The 'but' or 'however' — what has changed, what's broken, what threat or opportunity has emerged. This creates tension.\nRESOLUTION: Your recommendation. Should feel like the only logical response to the complication given the situation. Include 2-3 supporting actions.`,
    proptech_example: "SITUATION: The average cost to originate a mortgage is $12,000, with 50% going to sales compensation. COMPLICATION: LO compensation has inflated $1,500/loan above inflation since 2010, and lead-to-close rates remain stuck at ~10%, meaning most of that spend is wasted. RESOLUTION: Shift from lead-based to relationship-based origination — companies like Prosperity achieve 20-25% attach rates through agent partnerships, at a fraction of the per-loan marketing cost."
  },
  {
    id: "issue_tree",
    name: "Issue Tree (MECE Problem Decomposition)",
    type: "issue_tree",
    description: "Break a complex business problem into a tree of sub-problems that are Mutually Exclusive (no overlap) and Collectively Exhaustive (nothing missing). Each branch is a hypothesis that can be tested with data.",
    whenToUse: "When facing a complex problem and you don't know where to start. Issue trees prevent you from boiling the ocean — they force structured thinking and help you identify which branch of the problem deserves the most attention.",
    structure: `ROOT: Frame the core question (e.g., 'How can we increase profitability?')\nLEVEL 1 BRANCHES: 2-4 mutually exclusive sub-questions that fully cover the root question.\nLEVEL 2 BRANCHES: Break each Level 1 branch into 2-3 testable hypotheses.\nEVIDENCE: For each branch, identify what data would prove or disprove the hypothesis.\nPRIORITIZE: Mark which branches have the highest impact and are most testable.`,
    proptech_example: "ROOT: 'How can a mid-size brokerage grow profitably?' → Branch 1: Increase revenue per transaction (attach mortgage? add title/insurance?) → Branch 2: Increase transaction volume (recruit agents? improve conversion?) → Branch 3: Reduce cost per transaction (automate ops? improve agent-to-employee ratio?). Evidence: Real Brokerage achieves 140:1 agent-to-employee ratio vs. industry norm of ~30:1."
  },
  {
    id: "porters",
    name: "Porter's Five Forces",
    type: "porters",
    description: "Analyze the competitive intensity and attractiveness of a market by examining five forces: rivalry among existing competitors, threat of new entrants, threat of substitutes, bargaining power of buyers, and bargaining power of suppliers.",
    whenToUse: "When evaluating whether to enter a market, understanding why margins are compressed, or assessing how industry dynamics are shifting. Especially powerful in proptech where traditional forces are being disrupted by technology.",
    structure: `1. COMPETITIVE RIVALRY: Who are the direct competitors? How intense is competition? (e.g., commission compression, portal wars)\n2. THREAT OF NEW ENTRANTS: How easy is it for new players to enter? What are the barriers? (e.g., regulatory, network effects, capital)\n3. THREAT OF SUBSTITUTES: What alternatives exist? (e.g., FSBO, iBuyers, AI agents replacing human agents)\n4. BUYER POWER: How much leverage do customers have? (e.g., consumers, agents choosing brokerages)\n5. SUPPLIER POWER: How much leverage do suppliers have? (e.g., MLSs controlling data, LOs controlling relationships)\nSYNTHESIS: Which forces are strongest? Where is the strategic opportunity?`,
    proptech_example: "In residential brokerage: Rivalry is extreme (530+ MLSs, fragmented market). New entrant threat is high (eXp went from 0 to 90K agents in ~8 years). Substitute threat is moderate (iBuyers lost billions — Aalto lost $53M). Buyer power is HIGH (agents switch brokerages freely — $10B+ in commissions move annually). Supplier power is concentrated (MLSs, Zillow with 65-70% audience reach). Conclusion: the most powerful force is agent bargaining power, which is why agent value propositions matter more than consumer propositions."
  },
  {
    id: "value_chain",
    name: "Value Chain Analysis",
    type: "value_chain",
    description: "Map every step in the value creation process from start to finish, identify where value is created and captured, and find opportunities to integrate, disintermediate, or improve specific links in the chain.",
    whenToUse: "When trying to understand where profits pool in an industry, where to vertically integrate, or where technology can remove friction. Critical for proptech founders deciding which part of the transaction to own.",
    structure: `1. MAP THE CHAIN: List every step from consumer need to transaction close (e.g., Search → Match → Tour → Offer → Negotiate → Finance → Close → Move)\n2. VALUE CAPTURE: At each step, who captures value and how much? Use benchmarks.\n3. FRICTION POINTS: Where are the biggest pain points, delays, or costs?\n4. INTEGRATION OPPORTUNITIES: Which steps could be combined? Which intermediaries are vulnerable?\n5. YOUR POSITION: Where in the chain do you play? Where should you expand?`,
    proptech_example: "The real estate transaction chain: Lead Generation ($1,000+/funded loan) → Agent Matching (100M leads sold / 5M homes purchased = 5% efficiency) → Home Search (Zillow owns 65-70% of eyeballs) → Transaction (brokerages take 5-6%) → Mortgage ($12K origination cost) → Title/Insurance → Close. The biggest value capture is in mortgage and commission, but the biggest friction is in Lead→Agent matching. Companies like Courted and Zillow are attacking the matching layer."
  },
  {
    id: "mece",
    name: "MECE Breakdown",
    type: "mece",
    description: "Structure any analysis to be Mutually Exclusive (no overlap between categories) and Collectively Exhaustive (all possibilities covered). This is the foundational principle behind all McKinsey structured thinking.",
    whenToUse: "Anytime you need to categorize, segment, or organize information. Use it for market segmentation, revenue breakdowns, cost analysis, strategy options, or any situation where you need to be sure you haven't missed anything and haven't double-counted.",
    structure: `1. DEFINE THE WHOLE: What is the total universe you're breaking down?\n2. CHOOSE DIMENSIONS: Pick a cutting dimension (e.g., by customer type, by geography, by product, by channel)\n3. CREATE CATEGORIES: Each category must be mutually exclusive (no item fits two categories) and collectively exhaustive (every item fits somewhere)\n4. TEST: Ask 'Is there anything that falls between these categories?' (if yes, not ME) and 'Is there anything not covered?' (if yes, not CE)\n5. SIZE: Estimate the relative size of each category to prioritize.`,
    proptech_example: "Segmenting brokerage models (MECE): (1) Traditional franchise (Keller Williams, RE/MAX) — brand + training, agent pays fees. (2) Cloud-native (eXp, Real) — no offices, equity/rev-share, extreme efficiency. (3) Tech-integrated (Compass, Redfin) — heavy tech investment, lower agent autonomy. (4) Boutique/independent — local brand, relationship-driven. Test: Does every brokerage fit exactly one? Yes. Is anything missing? No. Now size them by transaction volume."
  },
];

// ============================================================
// Pre-built 2×2 Matrices (from transcript analysis)
// ============================================================

const TWO_BY_TWOS: TwoByTwo[] = [
  {
    name: "Brokerage Business Model Matrix",
    xAxis: { label: "Agent Autonomy", low: "Platform-directed", high: "Agent-directed" },
    yAxis: { label: "Technology Investment", low: "Low tech / traditional", high: "High tech / digital-first" },
    quadrants: [
      { position: "top_left", label: "Tech-Integrated Disruptors", description: "Heavy tech spend + platform controls the experience. High burn, hard to scale profitably.", examples: ["Compass", "Redfin", "Orchard (pivot to profitable)"] },
      { position: "top_right", label: "Cloud-Native Empowerment", description: "High tech + agent freedom. The growth quadrant — scalable, efficient, attractive to top producers.", examples: ["eXp Realty (90K+ agents)", "Real Brokerage (140:1 ratio)", "Side"] },
      { position: "bottom_left", label: "Traditional Franchise", description: "Established brand and training, limited tech. Stable but losing share to cloud-native models.", examples: ["Keller Williams", "RE/MAX", "Coldwell Banker"] },
      { position: "bottom_right", label: "Independent Operators", description: "Agent freedom but limited tech leverage. Works for top producers who don't need platform support.", examples: ["Boutique brokerages", "Solo teams", "Local independents"] },
    ],
    source: "Synthesized from Glenn Sanford (eXp), Tamir Poleg (Real), Chris Kelly (HSoA), Court Cunningham (Orchard)",
    insight: "The top-right quadrant (cloud-native empowerment) is capturing share fastest because it solves both sides: agents get autonomy AND technology. The key metric is agent-to-employee ratio — Real achieves 140:1 vs. traditional ~30:1.",
    applicableTo: ["agents", "founders"],
  },
  {
    name: "Mortgage Origination Strategy Matrix",
    xAxis: { label: "Origination Channel", low: "Direct-to-consumer", high: "Agent/partner-driven" },
    yAxis: { label: "Cost Efficiency", low: "High cost per loan", high: "Low cost per loan" },
    quadrants: [
      { position: "top_left", label: "Digital Efficiency Play", description: "Low cost DTC origination. The Rocket Mortgage dream — but 'mortgage is not a software business' with single-digit margins.", examples: ["Rocket Mortgage", "Better.com (struggled)", "LoanDepot"] },
      { position: "top_right", label: "Embedded Finance Winners", description: "Low cost through agent partnerships. The 'hand-to-hand combat' model that achieves 20-25% attach rates.", examples: ["Prosperity Home Mortgage", "HSoA mortgage", "Joint ventures"] },
      { position: "bottom_left", label: "Commodity Retail", description: "High cost DTC with no differentiation. The 'seven deadly sins' zone — $12K origination cost, 10% lead conversion.", examples: ["Most retail lenders", "Branch-heavy models"] },
      { position: "bottom_right", label: "Relationship Dependent", description: "Good partnerships but operationally expensive. LO comp inflation eroding margins.", examples: ["Traditional correspondent", "Wholesale without tech"] },
    ],
    source: "Synthesized from Justin Messer (Prosperity), Garth Graham (Stratmore), Varun Krishna (Rocket)",
    insight: "The top-right quadrant wins because agent partnerships provide warm, high-intent leads at a fraction of DTC marketing cost. The key insight: companies with good lead conversion spend $1,000 less per funded loan.",
    applicableTo: ["mortgage", "founders"],
  },
  {
    name: "Proptech Startup Survival Matrix",
    xAxis: { label: "Market Approach", low: "Different only", high: "Different AND Better" },
    yAxis: { label: "Unit Economics", low: "Negative / unproven", high: "Positive / proven" },
    quadrants: [
      { position: "top_left", label: "Pivot Required", description: "Innovative but economics don't work yet. Need to find the business model before cash runs out.", examples: ["Early-stage Opendoor", "Pre-pivot Orchard"] },
      { position: "top_right", label: "Sustainable Disruptors", description: "Different AND better with proven economics. The winners. Rare, but they reshape industries.", examples: ["Hemnet (Sweden)", "eXp Realty", "Zillow (marketplace)"] },
      { position: "bottom_left", label: "Dead Zone", description: "Different but not better, no unit economics. This is where $53M goes to die.", examples: ["Aalto ($53M lost)", "Most iBuyers", "Many proptech 2.0 startups"] },
      { position: "bottom_right", label: "Niche Profitable", description: "Better on economics but not truly different. Sustainable but limited upside.", examples: ["Courted (AI recruiting)", "Local tech brokerages"] },
    ],
    source: "Synthesized from Nick Narodny (Aalto), Court Cunningham (Orchard), Lisa Farrar (Hemnet)",
    insight: "Aalto's failure is the cautionary tale: they were different (off-market, lower fees) but NOT better on confidence and trust. The 3-Lever Consumer Value Model says you need at least 2 of 3: Save Money, Ease, Confidence. Aalto only had one.",
    applicableTo: ["founders"],
  },
  {
    name: "Agent Recruitment & Retention Matrix",
    xAxis: { label: "Financial Value", low: "Low splits / few incentives", high: "High splits / equity / rev-share" },
    yAxis: { label: "Platform Value", low: "Low support / tools", high: "High support / community / tech" },
    quadrants: [
      { position: "top_left", label: "Platform-First", description: "Great tools and support but agents pay for it through lower splits. Works for newer agents who need infrastructure.", examples: ["Compass", "Keller Williams (training-focused)"] },
      { position: "top_right", label: "Total Value Proposition", description: "Best financial deal AND best platform. The magnet for top producers. Hardest to build, hardest to beat.", examples: ["eXp (equity + cloud)", "Real (60% profit share + tech)"] },
      { position: "bottom_left", label: "Commodity Brokerage", description: "Neither great economics nor great platform. Agents stay out of inertia, leave when recruited.", examples: ["Many mid-tier franchises", "Under-invested independents"] },
      { position: "bottom_right", label: "Economics-Only Play", description: "Great splits but minimal platform. Attracts experienced agents who don't need support, but no moat.", examples: ["100% commission models", "Flat-fee brokerages"] },
    ],
    source: "Synthesized from Tamir Poleg (Real), Glenn Sanford (eXp), Sean Soderstrom (Courted), Wendy Forsythe",
    insight: "$10B+ in commissions move between firms annually when agents switch. Courted's ML model predicts agent attrition with 80% accuracy by tracking 4 of 5 key signals. The top-right quadrant firms have the lowest attrition because agents have BOTH financial and emotional reasons to stay.",
    applicableTo: ["agents", "founders"],
  },
];

// ============================================================
// Pre-built Issue Trees
// ============================================================

const ISSUE_TREES: IssueTreeTemplate[] = [
  {
    name: "Brokerage Profitability",
    rootQuestion: "How can a brokerage increase profitability without losing agents?",
    branches: [
      {
        branch: "Increase revenue per transaction",
        subBranches: [
          "Add mortgage (20-25% attach rate best-in-class vs. 5-8% average)",
          "Add title/insurance/home warranty services",
          "Increase agent productivity (more transactions per agent)",
        ],
        evidence: "Prosperity achieves 20-25% mortgage attach. HSoA does 240K transactions at $160B volume across integrated services.",
      },
      {
        branch: "Reduce cost per transaction",
        subBranches: [
          "Improve agent-to-employee ratio (Real: 140:1 vs. traditional ~30:1)",
          "Eliminate physical offices (eXp's cloud model)",
          "Automate compliance and back-office (AI/technology)",
        ],
        evidence: "Real Brokerage operates at 9% gross margin but is profitable due to 140:1 ratio. eXp's cloud model eliminated $200M+/year in office costs.",
      },
      {
        branch: "Improve agent retention to reduce recruitment costs",
        subBranches: [
          "Agent equity/rev-share programs (eXp grew 240% after introducing equity)",
          "Better technology platform as switching cost",
          "Community and culture investment",
        ],
        evidence: "$10B+ in commissions move when agents switch. Courted predicts attrition with 80% accuracy. eXp's equity program drove 240% agent growth in 2016.",
      },
    ],
    applicableTo: ["agents", "founders"],
  },
  {
    name: "Mortgage Growth Strategy",
    rootQuestion: "How can a mortgage company grow volume in a purchase-dominated market?",
    branches: [
      {
        branch: "Strengthen agent partnerships (relationship channel)",
        subBranches: [
          "Deploy LOs physically with agent teams ('hand-to-hand combat')",
          "Build joint venture partnerships with brokerages",
          "Create 'zombie effect' — agents who leave carry your brand to new firms",
        ],
        evidence: "Prosperity achieves 20-25% attach through physical presence with 40K agents. The 'zombie effect' turns agent departures into expansion vectors.",
      },
      {
        branch: "Improve conversion efficiency",
        subBranches: [
          "Adopt consultative sales model (Consult→Clarify→Compare→Close)",
          "Focus on WHY the consumer is buying, not just speed-to-lead",
          "Reduce application pull-through gap (50-70% current range)",
        ],
        evidence: "Companies with good lead conversion spend $1,000 less per funded loan. The W-H-Y framework is worth $1,000+/loan in marketing savings.",
      },
      {
        branch: "Reduce origination cost structure",
        subBranches: [
          "Address LO compensation inflation ($1,500/loan above inflation since 2010)",
          "Automate fulfillment (30% of $12K origination cost)",
          "Reduce compliance cost through technology (20% of origination cost)",
        ],
        evidence: "Average origination cost is $12K. Split: 50% sales, 20% compliance, 30% fulfillment. Software margins are 90-95% vs. mortgage single-digits.",
      },
    ],
    applicableTo: ["mortgage"],
  },
  {
    name: "Proptech Product-Market Fit",
    rootQuestion: "How do we achieve product-market fit in real estate technology?",
    branches: [
      {
        branch: "Nail the value proposition (must be Different AND Better)",
        subBranches: [
          "Score on 3-Lever model: Save Money + Ease + Confidence (need 2 of 3)",
          "Avoid the Aalto trap: different alone isn't enough without trust/confidence",
          "Test against agent persona segmentation (~8 distinct personas)",
        ],
        evidence: "Aalto was different (off-market) but failed on confidence — lost $53M. Orchard succeeded by scoring high on Ease AND Confidence (NPS: 70).",
      },
      {
        branch: "Find the right business model",
        subBranches: [
          "Avoid the 'Brokerage Pretzel' — pick a lane and defend it",
          "Understand that mortgage is NOT a software business (single-digit margins)",
          "Consider marketplace/platform economics over transactional revenue",
        ],
        evidence: "The Brokerage Pretzel: trying to serve too many segments kills positioning. Hemnet (Sweden) succeeded with pure marketplace model. Redfin's integrated model struggled.",
      },
      {
        branch: "Build defensible distribution",
        subBranches: [
          "Agent relationships compound over time (unlike consumer acquisition)",
          "MLS data access as moat or dependency (530+ MLSs in US)",
          "Network effects: 100M leads sold / 5M homes = massive inefficiency to solve",
        ],
        evidence: "Zillow reaches 65-70% of consumers but captures single-digit transaction share. Audience ≠ transaction power. Distribution without conversion is a cost center.",
      },
    ],
    applicableTo: ["founders"],
  },
];

// ============================================================
// Transcript Loading
// ============================================================

let episodes: Episode[] = [];

function loadTranscripts(): void {
  if (!fs.existsSync(TRANSCRIPT_DIR)) {
    console.error(`Warning: Transcript directory not found at ${TRANSCRIPT_DIR}`);
    console.error(`Set MIKENSEY_TRANSCRIPT_DIR environment variable to your transcript folder.`);
    return;
  }

  const files = fs.readdirSync(TRANSCRIPT_DIR).filter(f => f.endsWith(".txt"));

  for (const filename of files) {
    const filePath = path.join(TRANSCRIPT_DIR, filename);
    const content = fs.readFileSync(filePath, "utf-8");

    // Parse filename: YYYY-MM-DD_guest-name-title.txt
    const match = filename.match(/^(\d{4}-\d{2}-\d{2})_(.+)\.txt$/);
    if (!match) continue;

    const date = match[1];
    const slug = match[2];

    // Extract guest and title from first line of content
    const firstLine = content.split("\n")[0] || slug;
    const titleParts = firstLine.split(":");
    const guest = titleParts[0]?.trim() || slug.split("-").slice(0, 2).join(" ");
    const title = titleParts.slice(1).join(":").trim() || firstLine;

    episodes.push({
      id: slug,
      filename,
      date,
      guest,
      title: title || firstLine,
      content,
      wordCount: content.split(/\s+/).length,
    });
  }

  episodes.sort((a, b) => b.date.localeCompare(a.date));
  console.error(`Loaded ${episodes.length} podcast transcripts (${episodes.reduce((s, e) => s + e.wordCount, 0).toLocaleString()} words)`);
}

// ============================================================
// Search Utilities
// ============================================================

function searchTranscripts(query: string, limit: number = 5): Array<{ episode: Episode; matches: string[]; score: number }> {
  const terms = query.toLowerCase().split(/\s+/).filter(t => t.length > 2);
  const results: Array<{ episode: Episode; matches: string[]; score: number }> = [];

  for (const ep of episodes) {
    const lowerContent = ep.content.toLowerCase();
    let score = 0;
    const matches: string[] = [];

    for (const term of terms) {
      const regex = new RegExp(term, "gi");
      const termMatches = lowerContent.match(regex);
      if (termMatches) {
        score += termMatches.length;
      }
    }

    if (score > 0) {
      // Extract context snippets around matches
      const lines = ep.content.split("\n");
      for (const line of lines) {
        const lower = line.toLowerCase();
        if (terms.some(t => lower.includes(t)) && line.trim().length > 20) {
          matches.push(line.trim());
          if (matches.length >= 3) break;
        }
      }
      results.push({ episode: ep, matches, score });
    }
  }

  results.sort((a, b) => b.score - a.score);
  return results.slice(0, limit);
}

function truncateText(text: string, maxLen: number = CHARACTER_LIMIT): string {
  if (text.length <= maxLen) return text;
  return text.slice(0, maxLen) + `\n\n[Truncated — ${text.length - maxLen} characters omitted. Use offset parameter to read more.]`;
}

// ============================================================
// MCP Server
// ============================================================

const server = new McpServer({
  name: "mikensey-mcp-server",
  version: "1.0.0",
});

// --- Tool: Search ---
server.registerTool(
  "mikensey_search",
  {
    title: "Search Mikensey Knowledge Base",
    description: `Search across all Mike DelPrete podcast transcripts for topics, quotes, metrics, or advice.

Use this tool to find what industry leaders have said about specific topics in real estate, mortgage, and proptech.

Args:
  - query (string): Search terms (e.g., "mortgage attach rate", "agent retention", "AI in real estate")
  - limit (number): Max results to return (default: 5, max: 10)

Returns: Matching transcript excerpts with episode info, guest name, and relevant quotes.

Examples:
  - "mortgage attach rate" → finds discussions about mortgage integration success rates
  - "agent equity ownership" → finds eXp and Real Brokerage discussions
  - "cost of origination" → finds Stratmore Group data on mortgage economics`,
    inputSchema: {
      query: z.string().min(2).max(200).describe("Search terms to find in transcripts"),
      limit: z.number().int().min(1).max(10).default(5).describe("Maximum results to return"),
    },
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
  },
  async ({ query, limit }) => {
    const results = searchTranscripts(query, limit);

    if (results.length === 0) {
      return {
        content: [{ type: "text" as const, text: `No results found for "${query}". Try broader terms or check mikensey_list_episodes for available topics.` }],
      };
    }

    const lines: string[] = [`# Search Results: "${query}"`, "", `Found matches in ${results.length} episodes:`, ""];

    for (const r of results) {
      lines.push(`## ${r.episode.guest}: ${r.episode.title}`);
      lines.push(`*${r.episode.date} · ${r.episode.wordCount.toLocaleString()} words · Relevance score: ${r.score}*`);
      lines.push("");
      for (const match of r.matches) {
        lines.push(`> ${match}`);
        lines.push("");
      }
      lines.push("---");
      lines.push("");
    }

    return {
      content: [{ type: "text" as const, text: truncateText(lines.join("\n")) }],
    };
  }
);

// --- Tool: List Episodes ---
server.registerTool(
  "mikensey_list_episodes",
  {
    title: "List Mikensey Episodes",
    description: `List all available podcast episodes with guest names, dates, and topics.

Use this to browse what's available or find a specific episode.

Args:
  - filter (string, optional): Filter by guest name, topic, or keyword
  - limit (number): Max results (default: 20)
  - offset (number): Skip this many results for pagination (default: 0)

Returns: Episode list with id, guest, title, date, and word count.`,
    inputSchema: {
      filter: z.string().optional().describe("Optional filter by guest name or topic keyword"),
      limit: z.number().int().min(1).max(53).default(20).describe("Max results to return"),
      offset: z.number().int().min(0).default(0).describe("Skip results for pagination"),
    },
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
  },
  async ({ filter, limit, offset }) => {
    let filtered = episodes;
    if (filter) {
      const lowerFilter = filter.toLowerCase();
      filtered = episodes.filter(
        (ep) =>
          ep.guest.toLowerCase().includes(lowerFilter) ||
          ep.title.toLowerCase().includes(lowerFilter) ||
          ep.id.toLowerCase().includes(lowerFilter)
      );
    }

    const total = filtered.length;
    const page = filtered.slice(offset, offset + limit);

    const lines: string[] = [
      `# Mikensey Episodes${filter ? ` (filter: "${filter}")` : ""}`,
      "",
      `Showing ${page.length} of ${total} episodes:`,
      "",
    ];

    for (const ep of page) {
      lines.push(`- **${ep.guest}**: ${ep.title} *(${ep.date}, ${ep.wordCount.toLocaleString()} words)* — id: \`${ep.id}\``);
    }

    if (total > offset + limit) {
      lines.push("", `*${total - offset - limit} more episodes available. Use offset: ${offset + limit} to see next page.*`);
    }

    return {
      content: [{ type: "text" as const, text: lines.join("\n") }],
    };
  }
);

// --- Tool: Get Episode ---
server.registerTool(
  "mikensey_get_episode",
  {
    title: "Get Mikensey Episode Transcript",
    description: `Read the full or partial transcript of a specific podcast episode.

Use this to deep-dive into a specific conversation. Use mikensey_list_episodes or mikensey_search first to find the episode id.

Args:
  - episode_id (string): Episode slug (e.g., "justin-messer-hand-to-hand-combat-in-mortgage")
  - offset (number): Start reading from this line number (default: 0)
  - limit (number): Number of lines to return (default: 200)

Returns: Episode transcript text with metadata.`,
    inputSchema: {
      episode_id: z.string().min(1).describe("Episode id/slug from mikensey_list_episodes"),
      offset: z.number().int().min(0).default(0).describe("Start from this line number"),
      limit: z.number().int().min(1).max(500).default(200).describe("Number of lines to return"),
    },
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
  },
  async ({ episode_id, offset, limit }) => {
    const ep = episodes.find(
      (e) => e.id === episode_id || e.id.includes(episode_id) || e.filename.includes(episode_id)
    );

    if (!ep) {
      return {
        content: [{
          type: "text" as const,
          text: `Episode not found: "${episode_id}". Use mikensey_list_episodes to see available episodes.`,
        }],
      };
    }

    const lines = ep.content.split("\n");
    const totalLines = lines.length;
    const slice = lines.slice(offset, offset + limit);

    const header = [
      `# ${ep.guest}: ${ep.title}`,
      `*Date: ${ep.date} · ${ep.wordCount.toLocaleString()} words · Lines ${offset + 1}-${Math.min(offset + limit, totalLines)} of ${totalLines}*`,
      "",
    ];

    const footer: string[] = [];
    if (offset + limit < totalLines) {
      footer.push("", `*[${totalLines - offset - limit} more lines. Use offset: ${offset + limit} to continue reading.]*`);
    }

    return {
      content: [{
        type: "text" as const,
        text: truncateText([...header, ...slice, ...footer].join("\n")),
      }],
    };
  }
);

// --- Tool: Benchmarks ---
server.registerTool(
  "mikensey_get_benchmarks",
  {
    title: "Get Industry Benchmarks",
    description: `Look up real estate, mortgage, and proptech industry benchmarks and metrics from podcast conversations.

Contains specific numbers cited by industry leaders: attach rates, origination costs, agent productivity, growth rates, conversion rates, and more.

Args:
  - query (string, optional): Filter benchmarks by keyword (e.g., "mortgage", "agent", "cost")

Returns: Benchmark data with metric name, value, context, and source.

Examples:
  - "attach rate" → mortgage attach rate benchmarks from Prosperity, industry averages
  - "cost" → origination costs, marketing costs, compliance costs
  - "agent" → agent counts, growth rates, retention metrics
  - No query → returns all benchmarks`,
    inputSchema: {
      query: z.string().optional().describe("Filter benchmarks by keyword"),
    },
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
  },
  async ({ query }) => {
    let filtered = BENCHMARKS;
    if (query) {
      const lowerQuery = query.toLowerCase();
      filtered = BENCHMARKS.filter(
        (b) =>
          b.metric.toLowerCase().includes(lowerQuery) ||
          b.context.toLowerCase().includes(lowerQuery) ||
          b.source.toLowerCase().includes(lowerQuery) ||
          b.company.toLowerCase().includes(lowerQuery)
      );
    }

    if (filtered.length === 0) {
      return {
        content: [{ type: "text" as const, text: `No benchmarks found for "${query}". Try broader terms like "mortgage", "agent", or "cost".` }],
      };
    }

    const lines: string[] = [
      `# Industry Benchmarks${query ? ` (filter: "${query}")` : ""}`,
      "",
      `${filtered.length} benchmarks found:`,
      "",
    ];

    for (const b of filtered) {
      lines.push(`### ${b.metric}: **${b.value}**`);
      lines.push(`${b.context}`);
      lines.push(`*Source: ${b.source}, ${b.company} — "${b.episode}"*`);
      lines.push("");
    }

    return {
      content: [{ type: "text" as const, text: lines.join("\n") }],
    };
  }
);

// --- Tool: Frameworks ---
server.registerTool(
  "mikensey_get_frameworks",
  {
    title: "Get Strategy Frameworks",
    description: `Browse two categories of frameworks available in Mikensey:

1. **Industry Frameworks** — Mental models extracted from podcast conversations (e.g., 3-Lever Consumer Value Model, Brokerage Pretzel, Agent Value Equation, W-H-Y mortgage sales)
2. **Consulting Frameworks** — McKinsey-style analytical tools you can apply to any problem (2×2 Matrix, SCR, Issue Trees, Porter's Five Forces, Value Chain, MECE)

Args:
  - audience (string, optional): Filter industry frameworks by target audience — "agents", "mortgage", or "founders"
  - type (string, optional): Filter by framework type — "industry" (from podcasts) or "consulting" (McKinsey toolkit) or "all" (default)

Returns: Framework name, description, when to use, and examples.

To actually APPLY a consulting framework to your specific situation, use mikensey_analyze.`,
    inputSchema: {
      audience: z.enum(["agents", "mortgage", "founders"]).optional().describe("Filter industry frameworks by target audience"),
      type: z.enum(["industry", "consulting", "all"]).default("all").optional().describe("Show industry frameworks, consulting frameworks, or all"),
    },
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
  },
  async ({ audience, type }) => {
    const showType = type || "all";
    const lines: string[] = [
      `# Mikensey Frameworks${audience ? ` (for: ${audience})` : ""}${showType !== "all" ? ` — ${showType} only` : ""}`,
      "",
    ];

    // Industry frameworks (from podcasts)
    if (showType === "all" || showType === "industry") {
      let filtered = FRAMEWORKS;
      if (audience) {
        filtered = FRAMEWORKS.filter((f) => f.applicableTo.includes(audience));
      }

      lines.push(`## Industry Frameworks (from podcast conversations)`, "");
      lines.push(`${filtered.length} frameworks extracted from 53 episodes:`, "");

      for (const f of filtered) {
        lines.push(`### ${f.name}`);
        lines.push(`*Source: ${f.source}*`);
        lines.push(`*Useful for: ${f.applicableTo.join(", ")}*`);
        lines.push("");
        lines.push(f.description);
        lines.push("");
        lines.push("---");
        lines.push("");
      }
    }

    // Consulting frameworks (McKinsey toolkit)
    if (showType === "all" || showType === "consulting") {
      lines.push(`## Consulting Frameworks (McKinsey Toolkit)`, "");
      lines.push(`${CONSULTING_FRAMEWORKS.length} analytical frameworks available. Use \`mikensey_analyze\` to apply any of these to your specific situation.`, "");

      for (const cf of CONSULTING_FRAMEWORKS) {
        lines.push(`### ${cf.name} (\`${cf.id}\`)`);
        lines.push(cf.description);
        lines.push("");
        lines.push(`**When to use:** ${cf.whenToUse}`);
        lines.push("");
        lines.push(`**Example:** ${cf.proptech_example}`);
        lines.push("");
        lines.push("---");
        lines.push("");
      }

      // Also list pre-built 2x2 matrices
      const filtered2x2 = audience ? TWO_BY_TWOS.filter(m => m.applicableTo.includes(audience)) : TWO_BY_TWOS;
      if (filtered2x2.length > 0) {
        lines.push(`## Pre-Built 2×2 Matrices`, "");
        lines.push(`${filtered2x2.length} matrices ready to use with \`mikensey_analyze\`:`, "");
        for (const m of filtered2x2) {
          lines.push(`- **${m.name}**: ${m.xAxis.label} vs. ${m.yAxis.label} *(${m.source.split(",")[0]})*`);
        }
        lines.push("");
      }

      // List pre-built issue trees
      const filteredTrees = audience ? ISSUE_TREES.filter(t => t.applicableTo.includes(audience)) : ISSUE_TREES;
      if (filteredTrees.length > 0) {
        lines.push(`## Pre-Built Issue Trees`, "");
        for (const t of filteredTrees) {
          lines.push(`- **${t.name}**: ${t.rootQuestion}`);
        }
        lines.push("");
      }
    }

    return {
      content: [{ type: "text" as const, text: truncateText(lines.join("\n")) }],
    };
  }
);

// --- Tool: Analyze (Signature Consulting Tool) ---
server.registerTool(
  "mikensey_analyze",
  {
    title: "Mikensey Strategic Analysis",
    description: `Apply a McKinsey-style consulting framework to a business problem using real estate industry data.

This is Mikensey's signature tool. It doesn't just search transcripts — it THINKS like a consultant. Choose a framework, describe your situation, and get a structured strategic analysis backed by real industry evidence.

Available frameworks:
  - "2x2": 2×2 positioning matrix — plot options across two dimensions to reveal strategic positioning
  - "scr": Situation-Complication-Resolution — structure a recommendation as an irrefutable argument
  - "issue_tree": Issue Tree — decompose a complex problem into MECE sub-problems with testable hypotheses
  - "porters": Porter's Five Forces — analyze competitive dynamics and industry attractiveness
  - "value_chain": Value Chain Analysis — map where value is created and captured, find integration opportunities
  - "mece": MECE Breakdown — structure any analysis to be mutually exclusive and collectively exhaustive

Args:
  - framework (string): Which consulting framework to apply
  - situation (string): Describe your business context, challenge, or question
  - role (string): Your role — "agent", "broker", "mortgage_pro", or "founder"
  - custom_axes (string, optional): For 2×2 only — specify custom axes (e.g., "Growth Rate vs. Profitability")

Returns: A structured strategic analysis using the chosen framework, populated with real industry benchmarks, quotes from leaders, and specific recommendations.`,
    inputSchema: {
      framework: z.enum(["2x2", "scr", "issue_tree", "porters", "value_chain", "mece"]).describe("Consulting framework to apply"),
      situation: z.string().min(10).max(2000).describe("Your business situation, challenge, or question"),
      role: z.enum(["agent", "broker", "mortgage_pro", "founder"]).describe("Your role in the industry"),
      custom_axes: z.string().optional().describe("For 2×2 matrices: specify custom X and Y axes (e.g., 'Growth Rate vs. Profitability')"),
    },
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: false,
    },
  },
  async ({ framework, situation, role, custom_axes }) => {
    const audienceMap: Record<string, string> = {
      agent: "agents", broker: "agents", mortgage_pro: "mortgage", founder: "founders",
    };
    const audience = audienceMap[role] || "agents";

    // Get the consulting framework definition
    const consultingFW = CONSULTING_FRAMEWORKS.find(f => f.id === framework);
    if (!consultingFW) {
      return { content: [{ type: "text" as const, text: "Framework not found." }] };
    }

    // Search for relevant evidence
    const searchResults = searchTranscripts(situation, 5);

    // Find relevant benchmarks
    const situationTerms = situation.toLowerCase().split(/\s+/).filter(w => w.length > 3).slice(0, 8);
    const relevantBenchmarks = BENCHMARKS.filter((b) =>
      situationTerms.some((kw) =>
        b.metric.toLowerCase().includes(kw) ||
        b.context.toLowerCase().includes(kw) ||
        b.company.toLowerCase().includes(kw)
      )
    ).slice(0, 8);

    // Find relevant industry frameworks
    const relevantIndustryFW = FRAMEWORKS.filter(f => f.applicableTo.includes(audience));

    const lines: string[] = [
      `# Mikensey Analysis: ${consultingFW.name}`,
      "",
      `**Role:** ${role} | **Framework:** ${consultingFW.name} | **Date:** ${new Date().toISOString().split("T")[0]}`,
      "",
    ];

    // Framework-specific output
    if (framework === "2x2") {
      // Find matching pre-built 2x2 or provide template
      const matching2x2 = TWO_BY_TWOS.filter(m => m.applicableTo.includes(audience));

      lines.push("## 2×2 Matrix Analysis", "");
      lines.push("### Your Situation");
      lines.push(situation, "");

      if (custom_axes) {
        lines.push(`### Custom Matrix: ${custom_axes}`, "");
        lines.push("**Instructions for building your matrix:**");
        lines.push(consultingFW.structure, "");
      }

      if (matching2x2.length > 0) {
        lines.push("### Pre-Built Matrices Relevant to Your Role", "");
        for (const matrix of matching2x2) {
          lines.push(`#### ${matrix.name}`);
          lines.push(`**X-Axis:** ${matrix.xAxis.label} (${matrix.xAxis.low} → ${matrix.xAxis.high})`);
          lines.push(`**Y-Axis:** ${matrix.yAxis.label} (${matrix.yAxis.low} → ${matrix.yAxis.high})`, "");
          lines.push("| | " + matrix.xAxis.low + " | " + matrix.xAxis.high + " |");
          lines.push("|---|---|---|");
          const tl = matrix.quadrants.find(q => q.position === "top_left");
          const tr = matrix.quadrants.find(q => q.position === "top_right");
          const bl = matrix.quadrants.find(q => q.position === "bottom_left");
          const br = matrix.quadrants.find(q => q.position === "bottom_right");
          lines.push(`| **${matrix.yAxis.high}** | **${tl?.label}**: ${tl?.examples.join(", ")} | **${tr?.label}**: ${tr?.examples.join(", ")} |`);
          lines.push(`| **${matrix.yAxis.low}** | **${bl?.label}**: ${bl?.examples.join(", ")} | **${br?.label}**: ${br?.examples.join(", ")} |`);
          lines.push("");
          for (const q of matrix.quadrants) {
            lines.push(`- **${q.label}**: ${q.description}`);
          }
          lines.push("", `**Key Insight:** ${matrix.insight}`);
          lines.push(`*Source: ${matrix.source}*`, "");
          lines.push("---", "");
        }
      }
    } else if (framework === "scr") {
      lines.push("## SCR (Situation-Complication-Resolution) Analysis", "");
      lines.push("### Framework Structure");
      lines.push(consultingFW.structure, "");
      lines.push("### Your Situation Input");
      lines.push(situation, "");

      lines.push("### SCR Template Applied to Your Context", "");
      lines.push("**SITUATION** (undeniable facts):");
      lines.push("*[Use the benchmarks and evidence below to establish the baseline reality your audience agrees with.]*", "");
      lines.push("**COMPLICATION** (what has changed or is broken):");
      lines.push("*[Identify the tension — the 'but' or 'however' that demands action. Draw from industry trends below.]*", "");
      lines.push("**RESOLUTION** (your recommendation):");
      lines.push("*[Present 2-3 specific actions that feel like the inevitable response. Ground in frameworks and evidence.]*", "");

      lines.push("### Example SCR from Industry Data");
      lines.push(consultingFW.proptech_example, "");
    } else if (framework === "issue_tree") {
      // Find matching pre-built issue tree
      const matchingTree = ISSUE_TREES.find(t => t.applicableTo.includes(audience));

      lines.push("## Issue Tree (MECE Problem Decomposition)", "");
      lines.push("### Your Problem");
      lines.push(situation, "");

      lines.push("### How to Build Your Issue Tree");
      lines.push(consultingFW.structure, "");

      if (matchingTree) {
        lines.push(`### Pre-Built Issue Tree: ${matchingTree.name}`, "");
        lines.push(`**Root Question:** ${matchingTree.rootQuestion}`, "");
        for (let i = 0; i < matchingTree.branches.length; i++) {
          const branch = matchingTree.branches[i];
          lines.push(`**Branch ${i + 1}: ${branch.branch}**`);
          for (const sub of branch.subBranches) {
            lines.push(`  └─ ${sub}`);
          }
          lines.push(`  *Evidence: ${branch.evidence}*`);
          lines.push("");
        }
      }
    } else if (framework === "porters") {
      lines.push("## Porter's Five Forces Analysis", "");
      lines.push("### Your Market Context");
      lines.push(situation, "");
      lines.push("");
      lines.push("### Five Forces Framework");
      lines.push(consultingFW.structure, "");
      lines.push("");
      lines.push("### Industry Evidence for Your Analysis");
      lines.push(consultingFW.proptech_example, "");
    } else if (framework === "value_chain") {
      lines.push("## Value Chain Analysis", "");
      lines.push("### Your Position");
      lines.push(situation, "");
      lines.push("");
      lines.push("### Value Chain Framework");
      lines.push(consultingFW.structure, "");
      lines.push("");
      lines.push("### Industry Value Chain Evidence");
      lines.push(consultingFW.proptech_example, "");
    } else if (framework === "mece") {
      lines.push("## MECE Breakdown", "");
      lines.push("### Your Analysis Target");
      lines.push(situation, "");
      lines.push("");
      lines.push("### MECE Framework");
      lines.push(consultingFW.structure, "");
      lines.push("");
      lines.push("### Example MECE from Industry");
      lines.push(consultingFW.proptech_example, "");
    }

    // Add evidence sections for all frameworks
    if (relevantBenchmarks.length > 0) {
      lines.push("", "## Supporting Benchmarks", "");
      for (const b of relevantBenchmarks) {
        lines.push(`- **${b.metric}:** ${b.value} — ${b.context} *(${b.source}, ${b.company})*`);
      }
    }

    if (relevantIndustryFW.length > 0) {
      lines.push("", "## Related Industry Frameworks", "");
      for (const f of relevantIndustryFW.slice(0, 3)) {
        lines.push(`### ${f.name}`);
        lines.push(`*${f.source}*`);
        lines.push(f.description, "");
      }
    }

    if (searchResults.length > 0) {
      lines.push("", "## Relevant Transcript Evidence", "");
      for (const r of searchResults.slice(0, 3)) {
        lines.push(`### ${r.episode.guest} — ${r.episode.title} (${r.episode.date})`);
        for (const match of r.matches) {
          lines.push(`> ${match}`);
        }
        lines.push("");
      }
    }

    lines.push("", "## Next Steps");
    lines.push("- Use `mikensey_search` to find more evidence for specific branches or quadrants");
    lines.push("- Use `mikensey_get_episode` to read the full conversation from any cited source");
    lines.push("- Use `mikensey_analyze` with a different framework for another perspective");
    lines.push("- Use `mikensey_get_advice` for a complete SCR-structured strategy brief");

    return {
      content: [{ type: "text" as const, text: truncateText(lines.join("\n")) }],
    };
  }
);

// --- Tool: Strategic Advice (SCR format) ---
server.registerTool(
  "mikensey_get_advice",
  {
    title: "Get Strategic Advice (SCR Format)",
    description: `Get a McKinsey-style strategy brief structured as Situation-Complication-Resolution (SCR), grounded in real industry data from 53 podcast episodes.

This is the executive-ready output tool. It generates a complete strategy memo using the SCR framework:
- SITUATION: Undeniable facts about the current state (backed by benchmarks)
- COMPLICATION: What has changed or is broken (backed by transcript evidence)
- RESOLUTION: Specific recommendations with supporting data

For deeper analysis with specific frameworks (2×2, Issue Trees, Porter's, etc.), use mikensey_analyze instead.

Args:
  - role (string): Your role — "agent", "broker", "mortgage_pro", or "founder"
  - situation (string): Describe your business situation and challenge in detail
  - topic (string, optional): Focus area — "growth", "retention", "mortgage", "tech", "differentiation", "profitability"

Returns: An SCR-structured strategy brief with benchmarks, evidence, and specific recommendations.`,
    inputSchema: {
      role: z.enum(["agent", "broker", "mortgage_pro", "founder"]).describe("Your role in the industry"),
      situation: z.string().min(10).max(2000).describe("Describe your business situation and challenge"),
      topic: z.enum(["growth", "retention", "mortgage", "tech", "differentiation", "profitability"]).optional().describe("Optional focus area"),
    },
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: false,
    },
  },
  async ({ role, situation, topic }) => {
    // Find relevant transcript segments
    const searchResults = searchTranscripts(situation, 5);

    // Find relevant benchmarks
    const topicKeywords: Record<string, string[]> = {
      growth: ["agent", "growth", "scale"],
      retention: ["agent", "retention", "attrition"],
      mortgage: ["mortgage", "attach", "origination", "cost"],
      tech: ["technology", "AI", "platform"],
      differentiation: ["brand", "value", "different"],
      profitability: ["cost", "margin", "profit"],
    };

    const keywords = topic ? topicKeywords[topic] || [] : situation.toLowerCase().split(/\s+/).filter(w => w.length > 3).slice(0, 5);
    const relevantBenchmarks = BENCHMARKS.filter((b) =>
      keywords.some((kw) =>
        b.metric.toLowerCase().includes(kw) ||
        b.context.toLowerCase().includes(kw)
      )
    ).slice(0, 6);

    // Find relevant frameworks
    const audienceMap: Record<string, string> = {
      agent: "agents",
      broker: "agents",
      mortgage_pro: "mortgage",
      founder: "founders",
    };
    const relevantFrameworks = FRAMEWORKS.filter((f) =>
      f.applicableTo.includes(audienceMap[role] || "agents")
    );

    // Build SCR-structured advice
    const lines: string[] = [
      "# Mikensey Strategy Brief",
      "",
      `**Role:** ${role} | **Focus:** ${topic || "general"} | **Date:** ${new Date().toISOString().split("T")[0]}`,
      `**Format:** Situation → Complication → Resolution (SCR)`,
      "",
      "---",
      "",
      "## SITUATION",
      "*The baseline reality — facts your stakeholders already agree with.*",
      "",
    ];

    // Build Situation section from benchmarks
    if (relevantBenchmarks.length > 0) {
      for (const b of relevantBenchmarks.slice(0, 4)) {
        lines.push(`- ${b.metric}: **${b.value}** — ${b.context} *(${b.source}, ${b.company})*`);
      }
    } else {
      lines.push(`*[The user's situation: ${situation}]*`);
    }
    lines.push("");

    // Build Complication section from search results
    lines.push("## COMPLICATION");
    lines.push("*The 'but' or 'however' — what has changed, what's broken, what demands action.*");
    lines.push("");

    if (searchResults.length > 0) {
      for (const r of searchResults.slice(0, 3)) {
        lines.push(`**${r.episode.guest}** (${r.episode.title}, ${r.episode.date}):`);
        for (const match of r.matches) {
          lines.push(`> ${match}`);
        }
        lines.push("");
      }
    }

    lines.push("*Key tension: " + situation + "*");
    lines.push("");

    // Build Resolution section from frameworks
    lines.push("## RESOLUTION");
    lines.push("*The recommended path forward — should feel inevitable given the Situation and Complication.*");
    lines.push("");

    if (relevantFrameworks.length > 0) {
      lines.push("### Strategic Frameworks to Apply", "");
      for (const f of relevantFrameworks.slice(0, 3)) {
        lines.push(`**${f.name}** *(${f.source})*`);
        lines.push(f.description);
        lines.push("");
      }
    }

    // Add remaining benchmarks as supporting evidence
    if (relevantBenchmarks.length > 4) {
      lines.push("### Supporting Metrics", "");
      for (const b of relevantBenchmarks.slice(4)) {
        lines.push(`- **${b.metric}:** ${b.value} — ${b.context}`);
      }
      lines.push("");
    }

    lines.push("---");
    lines.push("");
    lines.push("## Dig Deeper");
    lines.push("- `mikensey_analyze` — Apply a specific framework (2×2, Issue Tree, Porter's) to this problem");
    lines.push("- `mikensey_search` — Find more transcript evidence on any topic above");
    lines.push("- `mikensey_get_episode` — Read the full conversation from any cited source");

    return {
      content: [{ type: "text" as const, text: truncateText(lines.join("\n")) }],
    };
  }
);

// ============================================================
// Main
// ============================================================

async function main(): Promise<void> {
  loadTranscripts();

  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("Mikensey MCP server running via stdio");
}

main().catch((error) => {
  console.error("Server error:", error);
  process.exit(1);
});
