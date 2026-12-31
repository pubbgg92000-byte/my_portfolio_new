"use client";

import { useEffect } from "react";
import Link from "next/link";
import { InnerPage } from "@/components/site/inner-page";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error(error); }, [error]);
  return (
    <InnerPage title="This page hit an error" intro="Try it again. If it keeps happening, the rest of the site still works.">
      <p className="hero-actions"><button type="button" className="button button-key" onClick={reset}>Try again</button><Link className="button" href="/">Home</Link></p>
    </InnerPage>
  );
}
