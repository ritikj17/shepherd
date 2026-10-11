"use client";

import { useEffect, useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import { MapPin } from "lucide-react";

interface DestinationAutocompleteProps {
  value: string;
  onChange: (name: string, lat?: number, lng?: number) => void;
  placeholder?: string;
  required?: boolean;
  id?: string;
  className?: string;
}

interface Place { label: string; lat: number; lng: number }
interface LegacyPlace { display_name: string; lat: string; lon: string }
interface PhotonFeature {
  geometry?: { coordinates?: number[] };
  properties?: { name?: string; street?: string; city?: string; state?: string; country?: string };
}

export function DestinationAutocomplete({
  value, onChange, placeholder = "Search for a place or address", required,
  id = "destination", className,
}: DestinationAutocompleteProps) {
  const [query, setQuery] = useState("");
  const [places, setPlaces] = useState<Place[]>([]);
  const [focused, setFocused] = useState(false);
  const [active, setActive] = useState(-1);
  const [status, setStatus] = useState("");
  const container = useRef<HTMLDivElement>(null);
  const search = query.trim();

  useEffect(() => {
    if (!focused || search.length < 3) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setStatus("Searching destinations…");
      try {
        const legacyEndpoint = process.env.NEXT_PUBLIC_GEOCODER_URL;
        const endpoint = new URL(legacyEndpoint || process.env.NEXT_PUBLIC_PHOTON_URL || "https://photon.komoot.io/api/");
        if (legacyEndpoint) endpoint.searchParams.set("format", "json");
        endpoint.searchParams.set("q", search);
        endpoint.searchParams.set("limit", "5");
        const response = await fetch(endpoint, { signal: controller.signal, credentials: "omit" });
        if (!response.ok) throw new Error("Place search unavailable");
        const data = await response.json();
        const results: Place[] = (legacyEndpoint
          ? (data as LegacyPlace[]).map(place => ({ label: place.display_name, lat: Number(place.lat), lng: Number(place.lon) }))
          : ((data as {features?: PhotonFeature[]}).features || []).map(feature => {
          const [lng, lat] = feature.geometry?.coordinates ?? [];
          const fields = feature.properties ?? {};
          const label = [...new Set([fields.name || fields.street, fields.city, fields.state, fields.country].filter(Boolean))].join(", ");
            return { label, lat, lng };
          })).filter(place => place.label && Number.isFinite(place.lat) && Number.isFinite(place.lng));
        if (!controller.signal.aborted) {
          setPlaces(results);
          setStatus(results.length ? "" : "No matching places. Try adding a city.");
        }
      } catch {
        if (!controller.signal.aborted) setStatus("Place search is unavailable. You can enter a destination manually.");
      }
    }, 450);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [search, focused]);

  function select(place: Place) {
    onChange(place.label, place.lat, place.lng);
    setQuery("");
    setPlaces([]);
    setStatus("");
    setActive(-1);
  }

  const open = focused && places.length > 0;
  return (
    <div ref={container} className="relative" onBlur={e => {
      if (!container.current?.contains(e.relatedTarget)) setFocused(false);
    }}>
      <Input id={id} value={value} placeholder={placeholder} autoComplete="off" required={required}
        maxLength={255} className={className} role="combobox" aria-autocomplete="list"
        aria-controls={`${id}-results`} aria-expanded={open}
        aria-activedescendant={open && active >= 0 ? `${id}-result-${active}` : undefined}
        onFocus={() => setFocused(true)}
        onChange={e => {
          onChange(e.target.value);
          setPlaces([]); setStatus(""); setActive(-1); setQuery(e.target.value.slice(0, 160));
        }}
        onKeyDown={e => {
          if (e.key === "Escape") { setPlaces([]); setActive(-1); return; }
          if (!open) return;
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            setActive(index => e.key === "ArrowDown" ? (index + 1) % places.length : (index <= 0 ? places.length - 1 : index - 1));
          }
          if (e.key === "Enter" && active >= 0) { e.preventDefault(); select(places[active]); }
        }} />
      <ul id={`${id}-results`} role="listbox" aria-label="Suggested destinations" hidden={!open}
        className="absolute inset-x-0 top-full z-50 mt-1 max-h-64 overflow-auto rounded-lg border border-input bg-popover p-1 text-popover-foreground shadow-lg">
        {places.map((place, index) => (
          <li key={`${place.lng}-${place.lat}-${index}`} id={`${id}-result-${index}`} role="option" aria-selected={active === index}
            onMouseDown={e => e.preventDefault()} onClick={() => select(place)}
            className="flex min-h-11 cursor-pointer items-center gap-2 rounded-md px-3 py-2 text-sm hover:bg-accent aria-selected:bg-accent">
            <MapPin aria-hidden="true" className="size-4 shrink-0 text-primary" />{place.label}
          </li>
        ))}
      </ul>
      <p className="mt-1 text-xs text-muted-foreground">Search text is sent to the map provider.</p>
      {focused && status && <p className="mt-1 text-sm text-muted-foreground" role="status">{status}</p>}
    </div>
  );
}
