"use client";
import { BarChart, Bar, XAxis, YAxis, ResponsiveContainer } from "recharts";
import { requests } from "@/lib/demo";
export function Chart() {
  return (
    <section className="panel min-w-0">
      <h2 className="font-bold mb-6">Units requested by part</h2>
      <ResponsiveContainer
        width="100%"
        height={210}
        minWidth={1}
        initialDimension={{ width: 300, height: 210 }}
      >
        <BarChart data={requests}>
          <XAxis dataKey="part" fontSize={12} />
          <YAxis width={25} allowDecimals={false} />
          <Bar dataKey="quantity" fill="#09796f" radius={[6, 6, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </section>
  );
}
