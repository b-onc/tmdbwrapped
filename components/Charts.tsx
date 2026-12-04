import React from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Cell,
  AreaChart,
  Area,
  ComposedChart,
  Line,
} from 'recharts';
import { YearlyTrendItem } from '../types';

interface RatingHistogramProps {
  data: { rating: number; label: string; count: number }[];
}

export const RatingHistogram: React.FC<RatingHistogramProps> = ({ data }) => {
  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 10, right: 0, left: 0, bottom: 0 }}>
          <XAxis
            dataKey="label"
            tick={{ fill: '#9ca3af', fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            interval={data.length > 12 ? 1 : 0}
          />
          <YAxis hide />
          <Tooltip
            cursor={{ fill: 'rgba(255,255,255,0.05)' }}
            contentStyle={{
              backgroundColor: '#18181b',
              border: '1px solid #27272a',
              borderRadius: '10px',
              color: '#fff',
              fontSize: '12px',
            }}
            formatter={(value: any) => [`${value} titles`, 'Rated']}
            labelFormatter={(label) => `Rating ${label}`}
          />
          <Bar dataKey="count" radius={[4, 4, 0, 0]}>
            {data.map((entry, index) => (
              <Cell key={`cell-${index}`} fill={entry.rating >= 8 ? '#ec4899' : '#8b5cf6'} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
};

interface MonthlyActivityProps {
  data: { name: string; count: number; minutes: number }[];
}

export const MonthlyActivityChart: React.FC<MonthlyActivityProps> = ({ data }) => {
  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 10, right: 10, left: 10, bottom: 0 }}>
          <defs>
            <linearGradient id="colorCount" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#06b6d4" stopOpacity={0.7} />
              <stop offset="95%" stopColor="#06b6d4" stopOpacity={0} />
            </linearGradient>
          </defs>
          <XAxis
            dataKey="name"
            tick={{ fill: '#9ca3af', fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            interval={0}
            padding={{ left: 10, right: 10 }}
          />
          <YAxis hide />
          <Tooltip
            contentStyle={{
              backgroundColor: '#18181b',
              border: '1px solid #27272a',
              borderRadius: '10px',
              color: '#fff',
              fontSize: '12px',
            }}
            formatter={(value: any) => [`${value} titles`, 'Watched']}
          />
          <Area
            type="monotone"
            dataKey="count"
            stroke="#06b6d4"
            fillOpacity={1}
            fill="url(#colorCount)"
            strokeWidth={2.5}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
};

interface DecadeDistProps {
  data: { decade: string; count: number }[];
}

export const DecadeDistributionChart: React.FC<DecadeDistProps> = ({ data }) => {
  const sorted = [...data].sort((a, b) => {
    const numA = parseInt(a.decade, 10);
    const numB = parseInt(b.decade, 10);
    if (!isNaN(numA) && !isNaN(numB)) return numA - numB;
    return a.decade.localeCompare(b.decade);
  });

  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={sorted} layout="vertical" margin={{ top: 0, right: 24, left: 0, bottom: 0 }}>
          <XAxis type="number" hide />
          <YAxis
            dataKey="decade"
            type="category"
            width={54}
            tick={{ fill: '#d4d4d8', fontSize: 12, fontWeight: 600 }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            cursor={{ fill: 'rgba(255,255,255,0.03)' }}
            contentStyle={{
              backgroundColor: '#18181b',
              border: '1px solid #27272a',
              borderRadius: '10px',
              color: '#fff',
              fontSize: '12px',
            }}
            formatter={(value: any) => [`${value} titles`, 'Released']}
          />
          <Bar dataKey="count" barSize={12} radius={[0, 4, 4, 0]}>
            {sorted.map((_, index) => (
              <Cell key={`cell-${index}`} fill="#f472b6" />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
};

interface YearlyTrendChartProps {
  data: YearlyTrendItem[];
}

export const YearlyTrendChart: React.FC<YearlyTrendChartProps> = ({ data }) => {
  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
          <XAxis
            dataKey="year"
            tick={{ fill: '#9ca3af', fontSize: 12 }}
            axisLine={false}
            tickLine={false}
          />
          <YAxis yAxisId="left" hide />
          <YAxis yAxisId="right" orientation="right" domain={[0, 10]} hide />
          <Tooltip
            cursor={{ fill: 'rgba(255,255,255,0.04)' }}
            contentStyle={{
              backgroundColor: '#18181b',
              border: '1px solid #27272a',
              borderRadius: '10px',
              color: '#fff',
              fontSize: '12px',
            }}
            formatter={(value: any, name: any) => {
              if (name === 'avgRating') return [Number(value).toFixed(1), 'Avg Rating'];
              return [`${value} titles`, 'Watched'];
            }}
          />
          <Bar yAxisId="left" dataKey="count" barSize={26} radius={[6, 6, 0, 0]} fill="#8b5cf6" />
          <Line
            yAxisId="right"
            type="monotone"
            dataKey="avgRating"
            stroke="#ec4899"
            strokeWidth={2.5}
            dot={{ r: 4, fill: '#ec4899' }}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
};