import React from 'react';

export const CardSkeleton = () => (
  <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 animate-pulse">
    <div className="w-full h-48 bg-slate-200 dark:bg-slate-800 rounded-xl mb-4"></div>
    <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-3/4 mb-2"></div>
    <div className="h-3 bg-slate-200 dark:bg-slate-800 rounded w-1/2 mb-4"></div>
    <div className="flex justify-between items-center pt-2">
      <div className="h-5 bg-slate-200 dark:bg-slate-800 rounded w-1/4"></div>
      <div className="h-8 bg-slate-200 dark:bg-slate-800 rounded-xl w-24"></div>
    </div>
  </div>
);

export const TableRowSkeleton = () => (
  <tr className="animate-pulse border-b border-slate-100 dark:border-slate-800">
    <td className="p-4"><div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-24"></div></td>
    <td className="p-4"><div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-32"></div></td>
    <td className="p-4"><div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-20"></div></td>
    <td className="p-4"><div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-16"></div></td>
    <td className="p-4"><div className="h-8 bg-slate-200 dark:bg-slate-800 rounded-lg w-20"></div></td>
  </tr>
);
