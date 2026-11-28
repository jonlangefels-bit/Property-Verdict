// Deal engine: a line-by-line port of the v7 Excel model's per-listing math (Map tab), default settings.
const S = {
  term: 30, closing: 0.03, consultant: 1200, reserveMonths: 3,
  vac: 0.05, roomVac: 0.08, roomUtil: 225, roomTurn: 40, maint: 0.05, capex: 0.05, other: 0,
  mgmtLive: 0, mgmtRented: 0.08, mgmtRooms: 0.12, furnish: 1000,
  assess: 0.4, hsEx: 10000, millageDefault: 28,
  rcBase: 0.901, rcSize: 0.54, rcDuplex: 1.058, rcHouse: 0.941, rcTown: 1.046, rcCondo: 1.045, bathPrem: 75,
  cnSqft: [5, 20, 40, 70], cnMonths: [1, 2, 4, 6], cnCont: 0.15, oldYear: 1970, medBelow: 0.2, heavyBelow: 0.35,
  eqMin: 0.2, eqRule: 0.7, refiLTV: 0.75, refiRate: 0.079, refiCost: 0.03,
  roomRent: 700, bedRent: 775, insRate: 0.007, util: 150,
  goCF: 100, goDSCR: 1.2, maybeDisc: 0.10, nRooms: 10,
  income: 4500, coIncome: 0, debts: 300, coDebts: 0, ami: 90000,
};
const MILLAGE = { "Unincorporated Cobb": 30.13, Kennesaw: 39.28, Marietta: 31.12, Acworth: 39.08, Smyrna: 36.15,
  "Powder Springs": 39.63, Austell: 35.41, Mableton: 34.63 };
// name, occupancy, qualifyBy, down[1,2,3-4], rate, ufmi, annMI, rentPct, frontDTI, backDTI, minDSCR, res[1,2,3-4], finRehab, arvCap, intOnly, points, refiAfter, maxCond, consultant, fha, incLimit
const L = (name, occ, qb, down, rate, ufmi, mi, rentPct, front, back, minD, res, fin, cap, io, pts, refi, maxC, cons, fha, il, note) =>
  ({ name, occ, qb, down, rate, ufmi, mi, rentPct, front, back, minD, res, fin, cap, io, pts, refi, maxC, cons, fha, il, note });
const LOANS = [
  L("FHA 203(b)", "Owner", "Income", [.035, .035, .035], .07, .0175, .0055, .75, .31, .43, 0, [0, 0, 3], 0, 0, 0, 0, 0, 1, 0, 1, 0, "3.5% down, move-in-ready homes only"),
  L("Conventional 5%", "Owner", "Income", [.05, .05, .05], .073, 0, .006, .75, .45, .45, 0, [0, 6, 6], 0, 0, 0, 0, 0, 1, 0, 0, 0, "5% down, PMI can drop off later"),
  L("HomeReady", "Owner", "Income", [.03, .05, .05], .072, 0, .0045, .75, .50, .50, 0, [0, 6, 6], 0, 0, 0, 0, 0, 1, 0, 0, 1, "3% down, income limit applies"),
  L("FHA 203(k) Limited", "Owner", "Income", [.035, .035, .035], .0725, .0175, .0055, .75, .31, .43, 0, [0, 0, 3], 1, 1.06, 0, 0, 0, 2, 0, 1, 0, "Up to $75k of repairs in the loan"),
  L("FHA 203(k) Standard", "Owner", "Income", [.035, .035, .035], .075, .0175, .0055, .75, .31, .43, 0, [0, 0, 3], 1, 1.06, 0, 0, 0, 3, 1, 1, 0, "Big rehabs in the loan, consultant required"),
  L("HomeStyle Renovation", "Owner", "Income", [.05, .05, .05], .076, 0, .006, .75, .45, .45, 0, [0, 6, 6], 1, .95, 0, 0, 0, 3, 0, 0, 0, "Conventional rehab loan"),
  L("Conventional investment", "Investor", "Income", [.15, .25, .25], .079, 0, 0, .75, .45, .45, 0, [6, 6, 6], 0, 0, 0, 0, 0, 1, 0, 0, 0, "15-25% down, no mortgage insurance"),
  L("DSCR loan", "Investor", "DSCR", [.20, .25, .25], .08, 0, 0, 0, 0, 0, 1.0, [6, 6, 6], 0, 0, 0, 0, 0, 2, 0, 0, 0, "Qualifies on the rent, not your income"),
  L("All cash", "Any", "None", [1, 1, 1], 0, 0, 0, 0, 0, 0, 0, [0, 0, 0], 0, 0, 0, 0, 0, 4, 0, 0, 0, "No loan payment, all your cash tied up"),
  L("Hard money", "Investor", "None", [.20, .20, .20], .12, 0, 0, 0, 0, 0, 0, [0, 0, 0], 1, .70, 1, .02, 1, 4, 0, 0, 0, "Short-term rehab loan, then refinance (BRRRR)"),
];
const pmt = (r, n, pv) => r === 0 ? pv / n : pv * r / (1 - Math.pow(1 + r, -n));
const CONDS = ["Light", "Medium", "Heavy", "Gut"];

// x: {price, beds, baths, sqft, year, hoa, zip, units, type ('house'|'town'|'condo'|'multi'), rent (total/mo, optional),
//     compRent (per unit), rehab, cond (1-4), arv, distressed (bool), millage, taxYear ($/yr), mode ('owner'|'investor'),
//     phase ('rented'|'living'), room (bool), spareRooms (bool), loans (indexes to compare), checkIncome (bool)}
function analyze(x, RT, opt = {}) {
  const s = Object.assign({}, S, opt.settings || {});
  const own = x.mode !== "investor", room = !!x.room, live = own && x.phase === "living";
  const C = +x.price || 0, D = Math.max(1, +x.beds || 0), E = Math.min(4, Math.max(1, +x.units || 1));
  const sqft = +x.sqft || 0, baths = +x.baths || 0, yr = +x.year || 0, hoa = +x.hoa || 0;
  const z = String(x.zip || "").trim().slice(0, 5), rt = RT[z];
  const millage = x.millage != null ? x.millage : s.millageDefault;
  const taxEff = x.taxYear > 0 && C > 0 ? x.taxYear / C : s.assess * millage / 1000;
  const TI = (taxEff + s.insRate) / 12;
  // rents
  const bpu = Math.min(4, Math.max(1, Math.round(D / E)));
  const typ = E >= 2 ? s.rcDuplex : x.type === "town" ? s.rcTown : x.type === "condo" ? s.rcCondo : s.rcHouse;
  const unitRentModel = rt ? rt[bpu] * s.rcBase * Math.pow(sqft > 0 ? Math.max(.6, Math.min(1.8, sqft / E / [750, 1050, 1350, 1800][bpu - 1])) : 1, s.rcSize) * typ * (1 + rt[5]) : 0;
  const XB = x.compRent > 0 ? x.compRent / Math.max(1, D / E) : unitRentModel > 0 ? unitRentModel / Math.max(1, D / E) : s.bedRent;
  const XR = s.roomRent + s.bathPrem * Math.min(1, Math.max(0, baths - E) / Math.max(1, D - E));
  const G = Math.max(0, (room ? Math.min(D, s.nRooms) : E) - (live ? 1 : 0));
  const spare = live && !room && x.spareRooms !== false ? Math.max(0, Math.min(Math.ceil(D / E), s.nRooms) - 1) : 0;
  const H = x.rent > 0 ? x.rent * G / (room ? D : E) : room ? G * XR : (D - (live ? Math.ceil(D / E) : 0)) * XB + spare * XR;
  const I = H * (1 - (room ? s.roomVac : s.vac));
  const mg = live ? s.mgmtLive : room ? s.mgmtRooms : s.mgmtRented;
  const J = s.util + s.other + hoa + (room ? s.roomUtil * E + G * s.roomTurn : spare * s.roomTurn) + D * XB * (s.maint + s.capex) + I * mg;
  const Lh = own ? Math.min(s.hsEx, C * s.assess / E) * millage / 1000 / 12 : 0;
  const K = C * TI - (live ? Lh : 0);
  // condition, rehab, ARV
  const areaPPSF = rt && rt[6] > 0 ? rt[6] : 0;
  const XP = sqft > 0 ? C / sqft : 0, XU = areaPPSF > 0 && XP > 0 ? 1 - XP / areaPPSF : 0;
  const cond = x.cond >= 1 ? x.cond : Math.max((yr > 0 && yr < s.oldYear) || x.distressed ? 2 : 1,
    areaPPSF > 0 && XU >= s.heavyBelow ? 3 : areaPPSF > 0 && XU >= s.medBelow ? 2 : 1);
  const rehab = x.rehab > 0 ? +x.rehab : sqft * s.cnSqft[cond - 1] * (1 + s.cnCont);
  const hm = s.cnMonths[cond - 1];
  const arvSrc = x.arv > 0 ? 1 : areaPPSF > 0 && sqft > 0 ? 2 : 3;
  const ARV = arvSrc === 1 ? +x.arv : arvSrc === 2 ? areaPPSF * sqft : C + rehab;
  // each loan
  const inc = s.income + s.coIncome;
  const res = (opt.loans || LOANS.map((_, i) => i)).map(i => {
    const p = LOANS[i];
    const fit = p.occ === "Any" || (own ? p.occ === "Owner" : p.occ === "Investor");
    const d = p.down[E === 1 ? 0 : E === 2 ? 1 : 2];
    const fin = p.fin * rehab + (p.fin && p.cons ? s.consultant : 0);
    const raw = (1 - d) * (C + fin);
    const loan = d >= 1 ? 0 : Math.min(raw, p.cap > 0 ? p.cap * ARV : 1e12);
    const per = p.io ? p.rate / 12 : (1 + p.ufmi) * pmt(p.rate / 12, s.term * 12, 1) + p.mi / 12;
    const ds = p.refi ? pmt(s.refiRate / 12, 360, s.refiLTV * ARV) : loan * per;
    const cf = I - ds - J - K;
    const noi = I - J - K;
    const dscr = ds > 0 ? noi / ds : 99;
    const condOK = cond <= p.maxC;
    // qualification
    const piti = ds + C * TI - Lh;
    let qual = true, why = "";
    if (p.qb === "DSCR") { qual = dscr >= p.minD; if (!qual) why = "Rent doesn't cover the payment " + p.minD.toFixed(2) + "x"; }
    else if (p.qb === "Income" && opt.checkIncome) {
      const rc = p.rentPct * D * XB * (own ? (E >= 2 ? (E - 1) / E : 0) : 1);
      const ss = p.fha && E >= 3 ? 0.75 * D * XB >= piti : true;
      const il = p.il ? inc * 12 <= s.ami : true;
      qual = piti + s.debts + s.coDebts <= p.back * (inc + rc) && piti <= p.front * (inc + rc) && ss && il;
    } else if (p.qb === "Income" && p.fha && E >= 3 && !(0.75 * D * XB >= piti)) { qual = false; why = "Fails FHA's 3-4 unit rent test"; }
    // cash needed
    const hold = hm * (loan * per + C * TI + s.util);
    const fee = p.fin && p.cons ? s.consultant : 0;
    const furn = room ? Math.max(0, Math.min(D, s.nRooms) - (own ? 1 : 0)) * s.furnish : 0;
    const resM = Math.max(p.res[E === 1 ? 0 : E === 2 ? 1 : 2], s.reserveMonths);
    const down = C + rehab + fee - loan + C * s.closing + p.pts * loan + hold;
    const cash = down + furn + resM * piti;
    // max offer for $0 cash flow
    const guess = arvSrc === 3;
    const co = d >= 1 ? 0 : p.refi ? (guess ? s.refiLTV * pmt(s.refiRate / 12, 360, 1) : 0)
      : loan < raw - 0.5 ? (guess ? p.cap * per : 0) : (1 - d) * per;
    const maxOffer = Math.max(0, (I - J + (live ? Lh : 0) - (ds - co * C)) / (co + TI));
    const allIn = C + rehab + C * s.closing + p.pts * loan + hold;
    return { i, name: p.name, note: p.note, fit, condOK, ok: fit && condOK, qual, why, loan, ds, cf, dscr, cash, reserves: resM * piti,
      maxOffer, disc: C > 0 ? Math.max(0, 1 - maxOffer / C) : 0, allIn, piti };
  });
  const usable = res.filter(r => r.ok && (opt.includeCash || r.name !== "All cash"));
  let best = null;
  for (const r of usable) { const k = r.cf - (r.qual ? 0 : 1e7); if (!best || k > best._k) { best = r; best._k = k; } }
  let verdict = "";
  if (best) verdict = best.cf >= s.goCF && best.dscr >= s.goDSCR ? "GO" : best.cf >= 0 || best.disc <= s.maybeDisc ? "MAYBE" : "PASS";
  const eq = best ? ARV - best.allIn : 0;
  return { verdict, best, loans: res, gross: H, collected: I, running: J, taxIns: K, tax: C * taxEff / 12 - (live ? Lh : 0), ins: C * s.insRate / 12,
    homestead: Lh, unitRent: E > 0 ? D * XB / E : 0, unitRentModel, bedRent: XB, roomRent: XR, cond, condName: CONDS[cond - 1], rehab, holdMonths: hm,
    arv: ARV, arvSrc, areaPPSF, ppsf: XP, below: XU, equity: eq, equityPct: ARV > 0 ? eq / ARV : 0, mao70: Math.max(0, s.eqRule * ARV - rehab),
    cashLeft: best ? best.allIn - s.refiLTV * ARV * (1 - s.refiCost) : 0, units: E, beds: D, rentSource: x.rent > 0 ? "yours" : x.compRent > 0 ? "comps" : rt ? "hud" : "default",
    rt, millage, taxEff };
}
if (typeof module !== "undefined") module.exports = { analyze, LOANS, S, MILLAGE };
