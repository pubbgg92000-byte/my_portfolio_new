"use client";

import { useDeferredValue, useEffect, useId, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { X } from "lucide-react";
import { casePath, CATEGORY_LABEL, type CatalogProject, type Category } from "@/content/projects/catalog-types";
import { ProjectLinks } from "./links";
import { Shot } from "./shot";

export type IndexItem = Pick<CatalogProject, "slug" | "title" | "category" | "kind" | "summary" | "role" | "status" | "year" | "stack" | "cover" | "links"> & { words: string };
type Filter = "all" | Category;
const FILTERS: readonly { id: Filter; label: string }[] = [{ id: "all", label: "All" }, ...(Object.entries(CATEGORY_LABEL) as [Category, string][]).map(([id, label]) => ({ id, label }))];

/** Every project in one list. The server sends all of them; search and filters only narrow what is already there. */
export function ProjectIndex({ items }: { items: readonly IndexItem[] }) {
  const id = useId();
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const words = useDeferredValue(query);
  const box = useRef<HTMLInputElement>(null);
  const ready = useRef(false);

  // The address keeps the choice, so a filtered list can be shared: /?type=creative&find=three#index
  useEffect(() => {
    const asked = new URLSearchParams(location.search);
    const type = asked.get("type");
    if (FILTERS.some((item) => item.id === type)) setFilter(type as Filter);
    if (asked.get("find")) setQuery(asked.get("find")!.slice(0, 60));
  }, []);
  useEffect(() => {
    if (!ready.current) { ready.current = true; return; }
    const url = new URL(location.href);
    if (filter === "all") url.searchParams.delete("type"); else url.searchParams.set("type", filter);
    if (words.trim()) url.searchParams.set("find", words.trim()); else url.searchParams.delete("find");
    if (url.href !== location.href) history.replaceState(history.state, "", url);
  }, [filter, words]);

  const found = useMemo(() => {
    const terms = words.toLowerCase().split(/\s+/).filter(Boolean);
    return items.filter((item) => terms.every((term) => item.words.includes(term)));
  }, [items, words]);
  const shown = found.filter((item) => filter === "all" || item.category === filter);
  const clear = () => { setFilter("all"); setQuery(""); box.current?.focus(); };
  const narrowed = filter !== "all" || query.trim() !== "";

  return (
    <div className="index">
      <div className="index-tools">
        <div className="index-search">
          <label htmlFor={`${id}-find`}>Search by name, technology or type</label>
          <input ref={box} id={`${id}-find`} type="search" value={query} maxLength={60} autoComplete="off" spellCheck={false} onChange={(event) => setQuery(event.target.value)} />
          {query ? <button type="button" onClick={() => { setQuery(""); box.current?.focus(); }} aria-label="Clear search"><X aria-hidden="true" /></button> : null}
        </div>
        <div className="index-filters" role="group" aria-label="Filter projects">
          {FILTERS.map((item) => (
            <button key={item.id} type="button" aria-pressed={filter === item.id} onClick={() => setFilter(item.id)}>
              {item.label} <span>{item.id === "all" ? found.length : found.filter(({ category }) => category === item.id).length}</span>
            </button>
          ))}
        </div>
      </div>
      <p className="index-count" role="status">
        {shown.length === items.length ? `All ${items.length} projects` : `${shown.length} of ${items.length} projects`}
        {narrowed && shown.length ? <button type="button" onClick={clear}>Show all</button> : null}
      </p>
      {shown.length ? (
        <ol className="index-list">
          {shown.map((item) => (
            <li key={item.slug} id={`project-${item.slug}`} className="project-row" data-morph>
              <Link className="row-picture" data-morph-picture href={casePath(item.slug)} tabIndex={-1} aria-hidden="true">
                <Shot asset={item.cover} title={item.title} kind={item.kind} sizes="160px" small decorative />
              </Link>
              <div className="row-main">
                <h3><Link href={casePath(item.slug)}>{item.title}</Link></h3>{/* Older links to experiments still land here. */}<span id={`experiment-${item.slug}`} />
                <p>{item.summary}</p>
              </div>
              <p className="row-meta"><strong>{CATEGORY_LABEL[item.category]}{item.year ? `, ${item.year.replace("-", "–")}` : ""}</strong><span>{item.role}</span><span>{item.status}</span></p>
              <p className="row-stack">{item.stack.join(", ")}</p>
              <ProjectLinks project={item} />
            </li>
          ))}
        </ol>
      ) : (
        <div className="index-empty">
          <p>No project matches {query.trim() ? <>“{query.trim()}”</> : "this filter"}{filter === "all" ? "" : ` in ${CATEGORY_LABEL[filter]}`}.</p>
          <button type="button" className="button" onClick={clear}>Show all {items.length} projects</button>
        </div>
      )}
    </div>
  );
}
