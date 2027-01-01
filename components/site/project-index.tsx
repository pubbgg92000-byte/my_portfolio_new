"use client";

import { useDeferredValue, useEffect, useId, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { X } from "lucide-react";
import { casePath, type CatalogProject, type Category } from "@/content/projects/catalog-types";
import type { ProjectGroup } from "@/content/site";
import { ProjectLinks } from "./links";
import { Shot } from "./shot";

export type IndexItem = Pick<CatalogProject, "slug" | "title" | "category" | "kind" | "summary" | "role" | "year" | "stack" | "cover" | "links"> & { words: string };
type Filter = "all" | Category;

/**
 * Every project by name, in the groups of the drive. On a wide screen the names stand beside one hoarding that shows the
 * project that is pointed at or focused; on a small one each project is a card. The server sends all of them, search and
 * filters only narrow what is already there.
 */
export function ProjectIndex({ items, groups }: { items: readonly IndexItem[]; groups: readonly ProjectGroup[] }) {
  const filters: readonly { id: Filter; label: string }[] = [{ id: "all", label: "All" }, ...groups.map(({ id, short }) => ({ id, label: short }))];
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
    if (groups.some((item) => item.id === type)) setFilter(type as Filter);
    if (asked.get("find")) setQuery(asked.get("find")!.slice(0, 60));
  }, [groups]);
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
  const [picked, setPicked] = useState("");
  const on = shown.some(({ slug }) => slug === picked) ? picked : shown[0]?.slug;
  const wait = useRef(0);
  // A short pause, so that the way from a name to the hoarding does not change it.
  const point = (slug: string) => { clearTimeout(wait.current); wait.current = window.setTimeout(() => setPicked(slug), 90); };
  useEffect(() => {
    const named = location.hash.match(/^#(?:project|experiment)-(.+)$/)?.[1];
    if (named) setPicked(named);
    return () => clearTimeout(wait.current);
  }, []);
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
          {filters.map((item) => (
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
        <div className="index-groups">
          {groups.map(({ id: group, name, note }) => {
            const mine = shown.filter(({ category }) => category === group);
            return mine.length ? (
              <section key={group} className="index-group" aria-labelledby={`${id}-${group}`}>
                <header><h3 id={`${id}-${group}`}>{name}</h3><p>{note}</p></header>
                <ol>
                  {mine.map((item) => (
                    <li key={item.slug} className="project-row" data-morph data-on={item.slug === on ? "" : undefined} onFocus={() => { clearTimeout(wait.current); setPicked(item.slug); }}>
                      <div className="row-name" onPointerEnter={(event) => { if (event.pointerType === "mouse") point(item.slug); }} onPointerLeave={() => clearTimeout(wait.current)}>
                        {/* Older links to experiments still land here. */}<span id={`experiment-${item.slug}`} />
                        <h4 id={`project-${item.slug}`}><Link href={casePath(item.slug)}>{item.title}</Link></h4>
                        <p>{item.kind}{item.year ? `, ${item.year.replace("-", "–")}` : ""}</p>
                      </div>
                      <div className="row-detail">
                        <div className="row-picture" data-morph-picture aria-hidden="true">
                          <Shot asset={item.cover} title={item.title} kind={item.kind} sizes="(max-width: 700px) 46vw, (max-width: 1000px) 31vw, 54vw" small decorative />
                        </div>
                        <p className="row-summary">{item.summary}</p>
                        <dl className="tools"><div><dt>My part</dt><dd>{item.role}</dd></div><div><dt>Built with</dt><dd>{item.stack.join(", ")}</dd></div></dl>
                        <ProjectLinks project={item} />
                      </div>
                    </li>
                  ))}
                </ol>
              </section>
            ) : null;
          })}
        </div>
      ) : (
        <div className="index-empty">
          <p>No project matches {query.trim() ? <>“{query.trim()}”</> : "this filter"}{filter === "all" ? "" : ` in “${groups.find((item) => item.id === filter)!.name}”`}.</p>
          <button type="button" className="button" onClick={clear}>Show all {items.length} projects</button>
        </div>
      )}
    </div>
  );
}
