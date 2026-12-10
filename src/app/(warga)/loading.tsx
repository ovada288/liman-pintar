import React from "react";

/**
 * Resident Portal Route Loading Skeleton
 * Conforms to LIMAN PINTAR DESIGN.md
 */
export default function WargaLoading() {
  return (
    <div className="min-h-screen bg-white flex flex-col gap-6 lg:gap-8 animate-pulse w-full max-w-portal mx-auto select-none p-4 sm:p-6 lg:p-8">
      {/* Top Banner Skeleton */}
      <div className="bg-white border border-border-primary border-t-[3px] border-t-brand-green-dark rounded-xl p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-xl bg-slate-100"></div>
          <div className="flex flex-col gap-2">
            <div className="h-6 w-48 bg-slate-200 rounded-md"></div>
            <div className="h-4 w-64 bg-slate-100 rounded-md"></div>
          </div>
        </div>
        <div className="h-10 w-28 bg-slate-200 rounded-md"></div>
      </div>

      {/* 3 Quick Action Cards Skeleton */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[1, 2, 3].map((i) => (
          <div
            key={i}
            className="p-5 rounded-xl bg-white border border-border-primary flex flex-col justify-between gap-4 min-h-[140px]"
          >
            <div className="flex justify-between items-center">
              <div className="w-12 h-12 rounded-xl bg-slate-100"></div>
              <div className="w-5 h-5 bg-slate-100 rounded"></div>
            </div>
            <div className="flex flex-col gap-2">
              <div className="h-5 w-40 bg-slate-200 rounded"></div>
              <div className="h-3 w-56 bg-slate-100 rounded"></div>
            </div>
          </div>
        ))}
      </div>

      {/* Dues Card & Agenda Skeleton */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-border-primary rounded-xl p-6 flex flex-col gap-4">
          <div className="h-6 w-48 bg-slate-200 rounded"></div>
          <div className="h-32 bg-slate-50 border border-slate-100 rounded-xl"></div>
        </div>

        <div className="lg:col-span-5 bg-white border border-border-primary rounded-xl p-6 flex flex-col gap-4">
          <div className="h-6 w-44 bg-slate-200 rounded"></div>
          <div className="h-20 bg-slate-50 border border-slate-100 rounded-xl"></div>
          <div className="h-20 bg-slate-50 border border-slate-100 rounded-xl"></div>
        </div>
      </div>
    </div>
  );
}
