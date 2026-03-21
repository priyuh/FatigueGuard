import React from 'react';
import { useFatigue } from '@/lib/FatigueContext';
import { Card } from '@/components/ui/card';
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, ReferenceLine, Area, AreaChart } from 'recharts';

export function SessionChart() {
  const { sessionHistory } = useFatigue();

  // If we don't have enough data, provide a flatline baseline to make UI look good
  const data = sessionHistory.length > 5 ? sessionHistory : [
    { time: '00:00:00', score: 0 },
    { time: '00:00:02', score: 0 }
  ];

  return (
    <Card className="p-6 glass-panel h-[300px] flex flex-col">
      <div className="mb-4">
        <h3 className="text-lg font-semibold">Fatigue Trend</h3>
        <p className="text-sm text-muted-foreground">Rolling 10-minute history</p>
      </div>
      <div className="flex-1 w-full min-h-0">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
            <defs>
              <linearGradient id="colorScore" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="hsl(var(--primary))" stopOpacity={0.3}/>
                <stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0}/>
              </linearGradient>
            </defs>
            <XAxis 
              dataKey="time" 
              stroke="hsl(var(--muted-foreground))" 
              fontSize={10} 
              tickMargin={10}
              minTickGap={30}
              axisLine={false}
              tickLine={false}
            />
            <YAxis 
              domain={[0, 100]} 
              stroke="hsl(var(--muted-foreground))" 
              fontSize={10}
              axisLine={false}
              tickLine={false}
              tickCount={5}
            />
            <Tooltip 
              contentStyle={{ 
                backgroundColor: 'hsl(var(--card))', 
                border: '1px solid hsl(var(--border))',
                borderRadius: '8px',
                boxShadow: '0 4px 12px rgba(0,0,0,0.5)'
              }}
              itemStyle={{ color: 'hsl(var(--primary))' }}
            />
            
            {/* Risk Thresholds */}
            <ReferenceLine y={75} stroke="hsl(var(--destructive))" strokeDasharray="3 3" opacity={0.5} />
            <ReferenceLine y={50} stroke="#f97316" strokeDasharray="3 3" opacity={0.5} />
            <ReferenceLine y={25} stroke="#eab308" strokeDasharray="3 3" opacity={0.5} />

            <Area 
              type="monotone" 
              dataKey="score" 
              stroke="hsl(var(--primary))" 
              strokeWidth={3}
              fillOpacity={1} 
              fill="url(#colorScore)" 
              animationDuration={500}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}
