"use client";

import { useRef, useState, type InputHTMLAttributes } from "react";

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & {
  teks?: string;
  /** Show the picked file's name next to the button (off when the caller shows it itself). */
  tampilkanNama?: boolean;
};

/**
 * A file picker that looks like the site's buttons, in Indonesian, instead of the browser's
 * default "Choose File / No file chosen"; the file name shows only once one is picked. The real input stays in the page (hidden) so forms,
 * `accept`, `multiple` and folder picking work as before. Safe inside a <label>: the button is
 * interactive content, so clicking it does not also trigger the label.
 */
export function PilihFile({ teks = "Pilih file", tampilkanNama = true, onChange, disabled, className, ...rest }: Props) {
  const ref = useRef<HTMLInputElement>(null);
  const [nama, setNama] = useState("");
  return (
    <span className={`pilih-file${className ? ` ${className}` : ""}`}>
      <input
        {...rest}
        ref={ref}
        type="file"
        className="sr-only"
        tabIndex={-1}
        disabled={disabled}
        onChange={(e) => {
          const fs = e.target.files;
          setNama(!fs?.length ? "" : fs.length === 1 ? fs[0].name : `${fs.length} file dipilih`);
          onChange?.(e);
        }}
      />
      <button type="button" className="btn ghost" disabled={disabled} onClick={() => ref.current?.click()}>
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><path d="M17 8l-5-5-5 5M12 3v12" /></svg>
        {teks}
      </button>
      {tampilkanNama && nama && <span className="pilih-file-nama" aria-live="polite">{nama}</span>}
    </span>
  );
}
