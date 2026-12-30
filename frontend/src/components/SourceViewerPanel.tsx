"use client";

import React, { useEffect, useRef, useState } from "react";
import { Download, FileText } from "lucide-react";
import { api, getFileDownloadUrl } from "@/lib/api";
import type { Citation, VaultDocDetail } from "@/lib/types";

interface SourceViewerPanelProps {
  citation: Citation | null;
}

export function SourceViewerPanel({ citation }: SourceViewerPanelProps) {
  const [doc, setDoc] = useState<VaultDocDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const highlightRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!citation) {
      setDoc(null);
      return;
    }
    let active = true;
    setLoading(true);
    api
      .getVaultDoc(citation.doc_id)
      .then((detail) => {
        if (active) setDoc(detail);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [citation]);

  useEffect(() => {
    if (doc && highlightRef.current) {
      highlightRef.current.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    }
  }, [doc, citation]);

  if (!citation) {
    return (
      <div className="h-full flex flex-col items-center justify-center p-10 text-center space-y-2">
        <FileText className="w-6 h-6 text-[#B7B3A9]" />
        <p className="text-[13px] font-medium text-[#2D2C29]">
          Select an inline citation
        </p>
        <p className="text-xs text-[#8A877E] max-w-xs leading-relaxed">
          Clicking any citation opens the underlying approved document scrolled
          to the exact verified paragraph.
        </p>
      </div>
    );
  }

  if (loading || !doc) {
    return (
      <div className="h-full flex items-center justify-center text-xs text-[#8A877E]">
        Loading {citation.doc_name}, p. {citation.page_num}...
      </div>
    );
  }

  const normalize = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();
  const targetNorm = normalize(citation.highlight_text || "");
  const targetPrefix = targetNorm.slice(0, 55);

  const renderHighlightedText = (blockText: string) => {
    if (!citation.highlight_text) return blockText;
    const idx = blockText
      .toLowerCase()
      .indexOf(citation.highlight_text.toLowerCase().slice(0, 48));
    if (idx === -1) {
      return (
        <mark className="bg-[#FDE68A]/55 text-[#141413] px-0.5 rounded-[2px]">
          {blockText}
        </mark>
      );
    }
    const len = Math.min(citation.highlight_text.length, blockText.length - idx);
    return (
      <>
        {blockText.slice(0, idx)}
        <mark className="bg-[#FDE68A]/65 text-[#141413] px-0.5 rounded-[2px]">
          {blockText.slice(idx, idx + len)}
        </mark>
        {blockText.slice(idx + len)}
      </>
    );
  };

  return (
    <div className="flex flex-col h-full bg-[#FAF9F6]">
      {/* Document Provenance Bar */}
      <div className="px-5 py-3.5 border-b border-[#E6E4DD] bg-[#FAF9F6] flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-0.5">
          <div className="flex items-center gap-2 text-[10.5px] font-mono text-[#78746C]">
            <span className="inline-flex items-center gap-1 text-[#166534] font-medium">
              <span className="w-1.5 h-1.5 rounded-full bg-[#15803D]" />
              {doc.approval_status.toUpperCase()}
            </span>
            <span>·</span>
            <span>{doc.doc_code}</span>
            <span>·</span>
            <span>
              p. {citation.page_num} / {doc.page_count}
            </span>
          </div>
          <h3 className="font-serif text-[15px] text-[#141413] truncate">
            {doc.title}
          </h3>
          <div className="text-[11px] text-[#78746C]">
            Signed off by {doc.approved_by || "Sarah Jenkins, CCO"} (
            {doc.approved_at})
          </div>
        </div>
        <a
          href={getFileDownloadUrl(doc.doc_id, doc.file_name)}
          download={doc.file_name}
          className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-[#D8D5CE] bg-white text-[11px] font-medium text-[#2D2C29] hover:bg-[#F5F4F0] transition"
        >
          <Download className="w-3 h-3" />
          PDF
        </a>
      </div>

      {/* Rendered Paper Sheets */}
      <div className="flex-1 overflow-y-auto p-5 space-y-4">
        {doc.pages.map((page) => {
          const isCitedPage = page.page_num === citation.page_num;
          return (
            <div
              key={page.page_num}
              className={`rounded-md border px-5 py-4 space-y-3.5 transition ${
                isCitedPage
                  ? "bg-white border-[#DFDCD4] shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
                  : "bg-white/60 border-[#ECEAE4] opacity-70"
              }`}
            >
              <div className="flex items-center justify-between pb-2 border-b border-[#F1EFEA] text-[10px] font-mono uppercase tracking-[0.06em] text-[#8A877E]">
                <span>Page {page.page_num}</span>
                {isCitedPage && (
                  <span className="text-[#92400E] font-medium">
                    Cited Passage
                  </span>
                )}
              </div>

              {page.blocks.map((block) => {
                const blockNorm = normalize(block.text);
                const titleNorm = normalize(block.section_title);
                const secTarget = normalize(citation.section_title || "");
                const isMatch =
                  isCitedPage &&
                  ((targetPrefix.length > 12 &&
                    blockNorm.includes(targetPrefix)) ||
                    (secTarget.length > 6 &&
                      (titleNorm.includes(secTarget) ||
                        secTarget.includes(titleNorm))));

                return (
                  <div
                    key={block.chunk_id}
                    ref={isMatch ? highlightRef : undefined}
                    className={`rounded-sm transition ${
                      isMatch
                        ? "bg-[#FEFBF0] border-l-2 border-l-[#B45309] pl-3.5 pr-3 py-2.5 -ml-1"
                        : ""
                    }`}
                  >
                    <h4 className="font-serif text-[13px] font-semibold text-[#141413] mb-1">
                      {block.section_title}
                    </h4>
                    <p className="text-[12.5px] text-[#3B3A36] leading-[1.68]">
                      {isMatch ? renderHighlightedText(block.text) : block.text}
                    </p>
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}
