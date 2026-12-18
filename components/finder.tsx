"use client";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { schema, search } from "@/lib/demo";
import { Button } from "./ui/button";
export function Finder() {
  const [query, setQuery] = useState("");
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({ resolver: zodResolver(schema) });
  const matches = search(query);
  return (
    <section className="panel">
      <form onSubmit={handleSubmit((data) => setQuery(data.part))}>
        <label htmlFor="part" className="font-bold">
          Part number or name
        </label>
        <div className="flex gap-2 mt-2 flex-wrap">
          <input
            {...register("part")}
            id="part"
            placeholder="Try 6205-2RS"
            className="flex-1 min-w-0 border border-slate-400 rounded-lg p-3"
          />
          <Button>Search</Button>
        </div>
        {errors.part && <p role="alert">{errors.part.message}</p>}
      </form>
      <h2 aria-live="polite" className="mt-8 font-bold">
        {matches.length} local leads {query && "for " + query}
      </h2>
      {!matches.length && (
        <p>Clear the field and search again to see all sample leads.</p>
      )}
      {matches.map((l) => (
        <article
          className="flex flex-wrap justify-between gap-3 border-t border-slate-200 mt-4 pt-4"
          key={l.source}
        >
          <div>
            <strong>
              {l.part} · {l.name}
            </strong>
            <p className="text-slate-600">{l.source}</p>
          </div>
          <span className="text-teal-800">
            {l.offer} · {l.km} km
          </span>
        </article>
      ))}
    </section>
  );
}
