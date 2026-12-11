import React from "react";

/**
 * Dashboard Route Loading Skeleton
 * Conforms to LIMAN PINTAR DESIGN.md with smooth shimmer pulse and zero layout shift.
 */
export default function DashboardLoading() {
  return (
    <div className="bg-white rounded-xl p-4 sm:p-6 border border-border-primary flex flex-col gap-6 lg:gap-8 animate-pulse w-full max-w-portal mx-auto select-none">
      {/* Top Banner Skeleton */}
      <div className="bg-white border border-border-primary border-t-[3px] border-t-brand-blue rounded-xl p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex flex-col gap-2">
          <div className="h-6 w-48 bg-slate-200 rounded-md"></div>
          <div className="h-4 w-72 bg-slate-100 rounded-md"></div>
        </div>
        <div className="flex gap-2">
          <div className="h-10 w-32 bg-slate-200 rounded-md"></div>
          <div className="h-10 w-32 bg-slate-200 rounded-md"></div>
        </div>
      </div>

      {/* KPI Cards Grid Skeleton (4 Columns) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="p-5 rounded-xl bg-white border border-border-primary flex flex-col justify-between gap-4 min-h-[132px]"
          >
            <div className="flex items-center justify-between">
              <div className="h-4 w-28 bg-slate-200 rounded"></div>
              <div className="w-10 h-10 rounded-xl bg-slate-100"></div>
            </div>
            <div className="flex flex-col gap-2">
              <div className="h-7 w-24 bg-slate-300 rounded-md"></div>
              <div className="h-3 w-20 bg-slate-100 rounded"></div>
            </div>
          </div>
        ))}
      </div>

      {/* Main Content Skeleton (Split Grid) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-white border border-border-primary rounded-xl p-6 flex flex-col gap-4">
          <div className="flex justify-between items-center pb-4 border-b border-border-primary">
            <div className="h-5 w-44 bg-slate-200 rounded"></div>
            <div className="h-4 w-20 bg-slate-100 rounded"></div>
          </div>
          <div className="flex flex-col gap-3">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-16 w-full bg-slate-50 border border-slate-100 rounded-lg"
              ></div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-4 flex flex-col gap-6">
          <div className="bg-white border border-border-primary rounded-xl p-5 flex flex-col gap-4">
            <div className="h-5 w-32 bg-slate-200 rounded"></div>
            <div className="h-24 bg-slate-50 rounded-lg border border-slate-100"></div>
            <div className="h-24 bg-slate-50 rounded-lg border border-slate-100"></div>
          </div>
        </div>
      </div>
    </div>
  );
}
