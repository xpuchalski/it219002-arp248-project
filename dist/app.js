const AFFORDABLE_THRESHOLD = 30;
const SEVERE_THRESHOLD = 50;
const PROOF_CHART_MAX_PERCENT = 100;
const FULL_TIME_HOURS_PER_WEEK = 40;
const WEEKS_PER_YEAR = 52;
const MONTHS_PER_YEAR = 12;

const tabs = [
  { key: 'context', label: '01 Affordability Standard' },
  { key: 'proof', label: '02 Wage vs Rent Burden' },
  { key: 'time', label: '03 Historical Divergence' },
  { key: 'calc', label: '04 Scenario Calculator' }
];

const state = {
  activeTab: 'context',
  wageMode: 'state',
  startYear: 2010,
  endYear: 2024,
  selectedCity: '',
  hourlyWage: 15,
  hoursPerWeek: FULL_TIME_HOURS_PER_WEEK,
  data: null
};

const nav = document.getElementById('tab-nav');
const content = document.getElementById('tab-content');
const dataSourceList = document.getElementById('data-source-list');

function formatCurrency(value) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0
  }).format(value);
}

function monthlyIncome(hourlyWage, hoursPerWeek = FULL_TIME_HOURS_PER_WEEK) {
  return (hourlyWage * hoursPerWeek * WEEKS_PER_YEAR) / MONTHS_PER_YEAR;
}

function rentBurdenPercent(monthlyRent, hourlyWage, hoursPerWeek = FULL_TIME_HOURS_PER_WEEK) {
  const income = monthlyIncome(hourlyWage, hoursPerWeek);
  if (income <= 0) return 0;
  return (monthlyRent / income) * 100;
}

function colorForPercent(percent) {
  if (percent <= AFFORDABLE_THRESHOLD) return 'var(--green)';
  if (percent <= SEVERE_THRESHOLD) return 'var(--yellow)';
  return 'var(--red)';
}

function buildDerivedMetros() {
  const federalWage = state.data.meta.federalMinimumWage;
  return state.data.metros.map((metro) => {
    const federalPercent = rentBurdenPercent(metro.monthlyRent, federalWage);
    const statePercent = rentBurdenPercent(metro.monthlyRent, metro.stateMinimumWage);
    return {
      ...metro,
      federalPercent,
      statePercent
    };
  });
}

function renderTabs() {
  nav.innerHTML = '';
  tabs.forEach((tab) => {
    const button = document.createElement('button');
    button.className = `tab-btn ${state.activeTab === tab.key ? 'active' : ''}`;
    button.textContent = tab.label;
    button.onclick = () => {
      state.activeTab = tab.key;
      render();
    };
    nav.appendChild(button);
  });
}

function renderMetroSourceList() {
  if (!dataSourceList || !state.data) return;

  dataSourceList.innerHTML = state.data.metros
    .map((metro) => {
      const annualIncome = metro.stateMinimumWage * FULL_TIME_HOURS_PER_WEEK * WEEKS_PER_YEAR;
      return `
        <article class="data-row">
          <h4>${metro.metro}</h4>
          <p>Minimum wage: <strong>${formatCurrency(metro.stateMinimumWage)}/h</strong></p>
          <p>Estimated annual income (full-time): <strong>${formatCurrency(annualIncome)}</strong></p>
          <p>Monthly one-bedroom rent: <strong>${formatCurrency(metro.monthlyRent)}</strong></p>
        </article>
      `;
    })
    .join('');
}

function renderContextTab() {
  content.innerHTML = `
    <h2>What Does Affordable Mean?</h2>
    <p>HUD’s affordability benchmark says housing is affordable when rent is at or below 30% of gross income. Above 30% is rent-burdened, and above 50% is severely rent-burdened.</p>
    <div class="card" style="max-width: 640px;">
      <div class="affordability-band">
        <span class="rent-zone">30% rent</span>
        <span class="income-zone">70% remaining income</span>
      </div>
      <p class="annotation"><strong>Annotation:</strong> Spending more than 30% of income on rent is considered rent-burdened.</p>
      <p class="small">Units: Percent of monthly gross income.</p>
    </div>
    <div class="story">
      <h3>Why It Matters</h3>
      <p>
        For minimum-wage workers, rent is usually the largest expense. When rent rises above 30% of income, households have less room for food, utilities, healthcare, transportation, and savings.
      </p>
      <p>
        At 50%+ rent burden, financial stability is hard to maintain and emergencies often lead to debt. In short, high rent pressure turns minimum wage into subsistence rather than independence.
      </p>
    </div>
  `;
}

function renderProofTab() {
  const metros = buildDerivedMetros();
  const sorted = metros
    .slice()
    .sort((a, b) => (state.wageMode === 'federal' ? b.federalPercent - a.federalPercent : b.statePercent - a.statePercent));

  content.innerHTML = `
    <h2>Minimum Wage vs Rent</h2>
    <div class="row">
      <button id="federal-btn" class="tab-btn ${state.wageMode === 'federal' ? 'active' : ''}">Federal Minimum Wage</button>
      <button id="state-btn" class="tab-btn ${state.wageMode === 'state' ? 'active' : ''}">State Minimum Wage</button>
    </div>
    <div class="bar-shell" id="proof-chart"></div>
  `;

  document.getElementById('federal-btn').onclick = () => {
    state.wageMode = 'federal';
    renderProofTab();
  };
  document.getElementById('state-btn').onclick = () => {
    state.wageMode = 'state';
    renderProofTab();
  };

  const chart = document.getElementById('proof-chart');
  const currentModeOverThirty = metros.filter((m) => {
    const value = state.wageMode === 'federal' ? m.federalPercent : m.statePercent;
    return value > AFFORDABLE_THRESHOLD;
  }).length;
  const currentModeOverFifty = metros.filter((m) => {
    const value = state.wageMode === 'federal' ? m.federalPercent : m.statePercent;
    return value > SEVERE_THRESHOLD;
  }).length;
  const topMetro = sorted[0];
  const topMetroPercent = topMetro[state.wageMode === 'federal' ? 'federalPercent' : 'statePercent'];
  const topBurdenNames = sorted
    .slice(0, 4)
    .map((metro) => metro.metro)
    .join(', ');

  chart.innerHTML = `
    <p class="axis-label"><strong>X-axis:</strong> % of monthly income spent on rent | <strong>Y-axis:</strong> Metro area</p>
    <div class="chart-scale">
      <span></span>
      <div class="ticks"><span>0%</span><span>25%</span><span>50%</span><span>75%</span><span>100%+</span></div>
      <span></span>
    </div>
    ${sorted
      .map((metro) => {
        const rawValue = state.wageMode === 'federal' ? metro.federalPercent : metro.statePercent;
        const scaledValue = Math.min(rawValue, PROOF_CHART_MAX_PERCENT);
        const displayLabel = rawValue > PROOF_CHART_MAX_PERCENT ? '100%+' : `${rawValue.toFixed(1)}%`;
        return `
          <div class="bar-row">
            <div>${metro.metro}</div>
            <div class="track">
              <div class="fill" style="width:${scaledValue}%;background:${colorForPercent(rawValue)}"></div>
            </div>
            <div>${displayLabel}</div>
          </div>
        `;
      })
      .join('')}
    <p class="annotation"><strong>Annotation:</strong> In ${topMetro.metro}, rent consumes ${topMetroPercent.toFixed(1)}% of monthly income in the current wage mode.</p>
    <p class="story">
      This view is the project’s proof machine because one switch changes interpretation instantly while keeping the same affordability rules. In the current mode, the highest burdens are concentrated in ${topBurdenNames}. The most important benchmark is the 30% line, because crossing it means rent starts crowding out other basic costs like food, transit, and health care. The 50% line remains a severe-burden warning, and in this mode ${currentModeOverThirty} of ${metros.length} metros are above 30% while ${currentModeOverFifty} are above 50%. What to notice is not just the highest city, but how quickly ranking and thresholds change when wage assumptions change.
    </p>
    <p class="small">Scale note: This chart is capped at 100%. Any value above 100% means monthly rent is higher than monthly income.</p>
  `;
}

function pathForSeries(points, xFromYear, yFromValue, valueKey) {
  return points
    .map((point, index) => `${index === 0 ? 'M' : 'L'} ${xFromYear(point.year)} ${yFromValue(point[valueKey])}`)
    .join(' ');
}

function renderTimeTab() {
  const all = state.data.timeSeries;
  const filtered = all.filter((point) => point.year >= state.startYear && point.year <= state.endYear);

  const yMin = Math.floor(Math.min(...filtered.flatMap((point) => [point.rentIndex, point.wageIncomeIndex])) / 10) * 10;
  const yMax = Math.ceil(Math.max(...filtered.flatMap((point) => [point.rentIndex, point.wageIncomeIndex])) / 10) * 10;

  const width = 860;
  const height = 340;
  const margin = { top: 20, right: 30, bottom: 40, left: 55 };
  const plotWidth = width - margin.left - margin.right;
  const plotHeight = height - margin.top - margin.bottom;

  const xFromYear = (year) => margin.left + ((year - state.startYear) / Math.max(state.endYear - state.startYear, 1)) * plotWidth;
  const yFromValue = (value) => margin.top + (1 - (value - yMin) / Math.max(yMax - yMin, 1)) * plotHeight;

  const rentPath = pathForSeries(filtered, xFromYear, yFromValue, 'rentIndex');
  const wagePath = pathForSeries(filtered, xFromYear, yFromValue, 'wageIncomeIndex');

  const p2020 = filtered.find((point) => point.year === 2020);
  const latest = filtered[filtered.length - 1];
  const post2020Gap = p2020 ? (latest.rentIndex - p2020.rentIndex) - (latest.wageIncomeIndex - p2020.wageIncomeIndex) : 0;

  content.innerHTML = `
    <h2>Has It Always Been This Bad?</h2>
    <div class="row">
      <label>Start year: <span id="start-label">${state.startYear}</span>
        <input id="start-range" type="range" min="2010" max="${state.endYear}" value="${state.startYear}" />
      </label>
      <label>End year: <span id="end-label">${state.endYear}</span>
        <input id="end-range" type="range" min="${state.startYear}" max="2024" value="${state.endYear}" />
      </label>
    </div>
    <p class="axis-label"><strong>X-axis:</strong> Year | <strong>Y-axis:</strong> Index (2010 = 100)</p>
    <svg width="${width}" height="${height}" role="img" aria-label="Indexed line chart for rent and minimum wage income">
      <line x1="${margin.left}" y1="${margin.top}" x2="${margin.left}" y2="${height - margin.bottom}" stroke="var(--muted)" />
      <line x1="${margin.left}" y1="${height - margin.bottom}" x2="${width - margin.right}" y2="${height - margin.bottom}" stroke="var(--muted)" />

      ${filtered
        .map(
          (point) => `
          <line x1="${xFromYear(point.year)}" y1="${height - margin.bottom}" x2="${xFromYear(point.year)}" y2="${height - margin.bottom + 4}" stroke="var(--muted)" />
          <text x="${xFromYear(point.year)}" y="${height - margin.bottom + 16}" text-anchor="middle" font-size="10">${point.year}</text>
        `
        )
        .join('')}

      <path d="${rentPath}" fill="none" stroke="var(--red)" stroke-width="3" />
      <path d="${wagePath}" fill="none" stroke="var(--blue)" stroke-width="3" />
    </svg>

    <div class="legend">
      <span><i class="badge" style="background:var(--red)"></i>Median rent index</span>
      <span><i class="badge" style="background:var(--blue)"></i>Minimum-wage income index</span>
    </div>
    <p class="annotation"><strong>Annotation:</strong> Post-2020 rent growth outpaced wage-income growth by ${post2020Gap.toFixed(0)} index points in the selected range.</p>
  `;

  document.getElementById('start-range').oninput = (event) => {
    state.startYear = Number(event.target.value);
    if (state.endYear < state.startYear) state.endYear = state.startYear;
    renderTimeTab();
  };

  document.getElementById('end-range').oninput = (event) => {
    state.endYear = Number(event.target.value);
    if (state.startYear > state.endYear) state.startYear = state.endYear;
    renderTimeTab();
  };
}

function renderCalculatorTab() {
  const metros = buildDerivedMetros();
  const selected = metros.find((metro) => metro.metro === state.selectedCity) || metros[0];
  const burden = rentBurdenPercent(selected.monthlyRent, state.hourlyWage, state.hoursPerWeek);

  const status = burden <= AFFORDABLE_THRESHOLD
    ? { text: 'Affordable (≤30%)', color: 'var(--green)' }
    : burden <= SEVERE_THRESHOLD
      ? { text: 'Burdened (30–50%)', color: 'var(--yellow)' }
      : { text: 'Severely burdened (50%+)', color: 'var(--red)' };

  content.innerHTML = `
    <h2>What Would It Take?</h2>
    <div class="row">
      <label>City
        <select id="city-select">
          ${metros.map((metro) => `<option value="${metro.metro}" ${metro.metro === selected.metro ? 'selected' : ''}>${metro.metro}</option>`).join('')}
        </select>
      </label>
      <label>Hourly wage ($)
        <input id="wage-input" type="number" min="7.25" max="60" step="0.25" value="${state.hourlyWage}" />
      </label>
      <label>Hours per week
        <input id="hours-input" type="number" min="1" max="80" step="1" value="${state.hoursPerWeek}" />
      </label>
    </div>

    <div class="card" style="margin-top:12px;max-width:520px;">
      <p>One-bedroom monthly rent in <strong>${selected.metro}</strong>: <strong>$${selected.monthlyRent.toFixed(0)}</strong></p>
      <p>Percent of monthly income spent on rent: <strong>${burden.toFixed(1)}%</strong></p>
      <p>Status: <strong style="color:${status.color}">${status.text}</strong></p>
    </div>
    <p class="small">Color coding: Green ≤30%, Yellow 30–50%, Red 50%+.</p>
    <div class="story">
      <h3>Conclusion</h3>
      <p>
        In most metro scenarios, rent is not affordable on minimum wage. Costs often exceed the 30% benchmark and can reach severe-burden levels, leaving too little for essentials and long-term stability. Even wages above minimum can still be insufficient in higher-cost markets.
      </p>
    </div>
  `;

  document.getElementById('city-select').onchange = (event) => {
    state.selectedCity = event.target.value;
    renderCalculatorTab();
  };
  document.getElementById('wage-input').oninput = (event) => {
    state.hourlyWage = Number(event.target.value);
    renderCalculatorTab();
  };
  document.getElementById('hours-input').oninput = (event) => {
    state.hoursPerWeek = Number(event.target.value);
    renderCalculatorTab();
  };
}

function render() {
  renderTabs();

  if (state.activeTab === 'context') {
    renderContextTab();
    return;
  }
  if (state.activeTab === 'proof') {
    renderProofTab();
    return;
  }
  if (state.activeTab === 'time') {
    renderTimeTab();
    return;
  }
  renderCalculatorTab();

  content.insertAdjacentHTML(
    'beforeend',
    `<p class="footer-note">Limitation: Assumes full-time work and excludes taxes, roommates, and housing subsidies.</p>`
  );
}

async function init() {
  const response = await fetch('/data/processed.json');
  if (!response.ok) {
    content.innerHTML = '<p>Failed to load data.</p>';
    return;
  }

  state.data = await response.json();
  state.startYear = state.data.timeSeries[0].year;
  state.endYear = state.data.timeSeries[state.data.timeSeries.length - 1].year;
  state.selectedCity = state.data.metros[0].metro;

  renderMetroSourceList();
  render();
}

init();
