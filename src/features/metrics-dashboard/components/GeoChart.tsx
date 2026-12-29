import { type FC, useMemo, useState } from "react";
import { ButtonGroup, ToggleButton } from "react-bootstrap";
import type { Metric } from "../domain/Entity/Metric";
import { useGeoChartData } from "../hooks/useGeoChartData";
import worldMapData from "./worldMapData.json" with { type: "json" };

interface CountryShape {
  code: string;
  name: string;
  d: string;
}

const COUNTRIES: readonly CountryShape[] = worldMapData.countries;
const MAP_CODES = new Set(COUNTRIES.map((country) => country.code));

// Light-to-dark VariaMos blue color scale (#a8cbe8 -> #1C5C9E)
const EMPTY_FILL = "#e9ecef";
const MIN_RGB: readonly [number, number, number] = [168, 203, 232];
const MAX_RGB: readonly [number, number, number] = [28, 92, 158];

const fillForVisits = (visits: number, maxVisits: number): string => {
  if (visits <= 0 || maxVisits <= 0) return EMPTY_FILL;
  const ratio = Math.sqrt(visits / maxVisits);
  const r = Math.round(MIN_RGB[0] + (MAX_RGB[0] - MIN_RGB[0]) * ratio);
  const g = Math.round(MIN_RGB[1] + (MAX_RGB[1] - MIN_RGB[1]) * ratio);
  const b = Math.round(MIN_RGB[2] + (MAX_RGB[2] - MIN_RGB[2]) * ratio);
  return `rgb(${r}, ${g}, ${b})`;
};

const formatVisitLabel = (name: string, visits: number): string =>
  `${name}: ${visits.toLocaleString("en")} ${visits === 1 ? "visit" : "visits"}`;

type CountryRow = (string | number | null | undefined)[];

const summarizeVisits = (rawData: CountryRow[] | undefined) => {
  const visitsByCode = new Map<string, number>();
  let maxVisits = 0;
  if (!rawData || rawData.length <= 1) return { visitsByCode, maxVisits };

  for (const row of rawData.slice(1)) {
    const rawCountry = row[0];
    if (rawCountry === null || rawCountry === undefined) continue;
    const code = String(rawCountry).trim().toLowerCase();
    if (!MAP_CODES.has(code)) continue;
    const value = (visitsByCode.get(code) ?? 0) + (Number(row[1]) || 0);
    visitsByCode.set(code, value);
    if (value > maxVisits) maxVisits = value;
  }
  return { visitsByCode, maxVisits };
};

// Visits whose country is unknown arrive with a null code; the map cannot draw
// them so a summary line reports their total.
const unknownVisitsOf = (rows: CountryRow[]) =>
  rows
    .filter((row) => row[0] === null || row[0] === undefined)
    .reduce((total, row) => total + (Number(row[1]) || 0), 0);

interface CountryPathProps {
  country: CountryShape;
  visits: number;
  maxVisits: number;
  isSelected: boolean;
  onSelect: (code: string | null) => void;
}

const CountryPath: FC<CountryPathProps> = ({
  country,
  visits,
  maxVisits,
  isSelected,
  onSelect,
}) => {
  const label = formatVisitLabel(country.name, visits);
  const fill = fillForVisits(visits, maxVisits);
  const stroke = isSelected ? "#0b2e59" : "#ffffff";
  const strokeWidth = isSelected ? 1.4 : 0.6;

  if (visits <= 0) {
    return (
      <path
        d={country.d}
        data-country={country.code}
        fill={fill}
        stroke={stroke}
        strokeWidth={strokeWidth}
      >
        <title>{label}</title>
      </path>
    );
  }

  return (
    <path
      d={country.d}
      data-country={country.code}
      fill={fill}
      stroke={stroke}
      strokeWidth={strokeWidth}
      role="option"
      aria-selected={isSelected}
      tabIndex={0}
      aria-label={label}
      onMouseEnter={() => onSelect(country.code)}
      onMouseLeave={() => onSelect(null)}
      onFocus={() => onSelect(country.code)}
      onBlur={() => onSelect(null)}
      onClick={() => onSelect(country.code)}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onSelect(country.code);
        }
      }}
    >
      <title>{label}</title>
    </path>
  );
};

interface MapFooterProps {
  activeCountry: CountryShape | undefined;
  activeVisits: number;
  maxVisits: number;
}

const MapFooter: FC<MapFooterProps> = ({
  activeCountry,
  activeVisits,
  maxVisits,
}) => (
  <div
    className="d-flex flex-wrap justify-content-between align-items-center gap-2 mt-2 small text-muted"
    style={{ minHeight: "1.5rem" }}
  >
    <span aria-live="polite">
      {activeCountry
        ? formatVisitLabel(activeCountry.name, activeVisits)
        : "Hover or focus a country to inspect visits."}
    </span>
    {maxVisits > 0 ? (
      <span
        className="d-inline-flex align-items-center gap-1"
        aria-hidden="true"
      >
        <span>1</span>
        <span
          style={{
            display: "inline-block",
            width: "4rem",
            height: "0.6rem",
            borderRadius: "2px",
            background: "linear-gradient(90deg, #a8cbe8, #1C5C9E)",
          }}
        />
        <span>{maxVisits.toLocaleString("en")}</span>
      </span>
    ) : null}
  </div>
);

export interface GeoChartProps {
  metric: Metric;
}

export const GeoChart: FC<GeoChartProps> = ({ metric }) => {
  const {
    activeFilter,
    data: rawData,
    filterOptions,
    setFilter,
  } = useGeoChartData(metric);
  const [selectedCode, setSelectedCode] = useState<string | null>(null);

  const { visitsByCode, maxVisits } = useMemo(
    () => summarizeVisits(rawData),
    [rawData],
  );
  const visitedCountries = useMemo(
    () => COUNTRIES.filter((c) => (visitsByCode.get(c.code) ?? 0) > 0),
    [visitsByCode],
  );
  const unvisitedCountries = useMemo(
    () => COUNTRIES.filter((c) => (visitsByCode.get(c.code) ?? 0) <= 0),
    [visitsByCode],
  );
  const unknownVisits = unknownVisitsOf(rawData?.slice(1) ?? []);
  const activeCountry = selectedCode
    ? COUNTRIES.find((country) => country.code === selectedCode)
    : undefined;
  const activeVisits = activeCountry
    ? (visitsByCode.get(activeCountry.code) ?? 0)
    : 0;

  return (
    <section className="border rounded p-3 h-100" aria-label={metric.title}>
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2">
        <h3 className="fs-5 m-0">
          {metric.title} - {activeFilter}
        </h3>

        <ButtonGroup size="sm">
          {filterOptions.map((option) => (
            <ToggleButton
              key={option}
              id={`radio-${option}`}
              type="radio"
              variant="outline-primary"
              name="radio"
              value={option}
              checked={activeFilter === option}
              onChange={() => setFilter(option)}
            >
              {option}
            </ToggleButton>
          ))}
        </ButtonGroup>
      </div>

      <p className="text-muted small mb-0">
        Visits by country, every year, whatever the period.
      </p>
      {unknownVisits > 0 ? (
        <p className="text-muted small mb-0">
          No recognized country ({unknownVisits.toLocaleString("en")}{" "}
          {unknownVisits === 1 ? "visit" : "visits"})
        </p>
      ) : null}

      <div className="mt-2">
        <svg
          viewBox={worldMapData.viewBox}
          role="img"
          aria-label={`World map of ${metric.title.toLowerCase()} for ${activeFilter}`}
          className="w-100 d-block"
          style={{ height: "auto", maxHeight: "340px" }}
        >
          <g data-map-layer="countries">
            {unvisitedCountries.map((country) => (
              <CountryPath
                key={country.code}
                country={country}
                visits={0}
                maxVisits={maxVisits}
                isSelected={false}
                onSelect={setSelectedCode}
              />
            ))}
            {visitedCountries.length > 0 ? (
              <g role="listbox" aria-label="Countries with visits">
                {visitedCountries.map((country) => (
                  <CountryPath
                    key={country.code}
                    country={country}
                    visits={visitsByCode.get(country.code) ?? 0}
                    maxVisits={maxVisits}
                    isSelected={selectedCode === country.code}
                    onSelect={setSelectedCode}
                  />
                ))}
              </g>
            ) : null}
          </g>
        </svg>

        <MapFooter
          activeCountry={activeCountry}
          activeVisits={activeVisits}
          maxVisits={maxVisits}
        />
      </div>
    </section>
  );
};
