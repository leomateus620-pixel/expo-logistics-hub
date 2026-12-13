import { PieChart, Pie, Cell } from 'recharts';

// A single verified pair. The accessible figures live in the adjacent text.
export default function ShareChart({ numerator, denominator }: { numerator: number; denominator: number }) {
  return (
    <div aria-hidden="true" className="fa-ring">
      <PieChart width={94} height={94} accessibilityLayer={false}>
        <Pie
          data={[{ value: numerator }, { value: denominator - numerator }]}
          dataKey="value"
          startAngle={90}
          endAngle={-270}
          innerRadius={34}
          outerRadius={44}
          isAnimationActive={false}
          stroke="none"
        >
          <Cell fill="var(--fa-accent)" />
          <Cell fill="var(--fa-line)" />
        </Pie>
      </PieChart>
    </div>
  );
}
