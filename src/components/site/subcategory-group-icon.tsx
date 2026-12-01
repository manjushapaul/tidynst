"use client";

import { useState } from "react";

export function SubcategoryGroupIcon({ src, name }: { src: string | null; name: string }) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  if (src && failedSrc !== src) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt=""
        aria-hidden="true"
        className="size-[75px] object-contain"
        onError={() => setFailedSrc(src)}
      />
    );
  }

  return (
    <span aria-hidden="true" className="font-serif text-xl text-oak-deep">
      {name.slice(0, 1)}
    </span>
  );
}
