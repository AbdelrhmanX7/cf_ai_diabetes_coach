interface LogCardProps {
  data: {
    glucose?: { value: number; logged_at: string };
    insulin?: { units: number; type?: string; logged_at: string };
    meal?: { description: string; carbs?: number; logged_at: string };
  };
}

export default function LogCard({ data }: LogCardProps) {
  return (
    <div className="log-card">
      {data.glucose && (
        <div className="log-item">
          <span className="log-icon">&#x1FA78;</span>
          <span>Glucose: {data.glucose.value} mg/dL</span>
        </div>
      )}
      {data.insulin && (
        <div className="log-item">
          <span className="log-icon">&#x1F489;</span>
          <span>
            Insulin: {data.insulin.units}u{" "}
            {data.insulin.type && `(${data.insulin.type})`}
          </span>
        </div>
      )}
      {data.meal && (
        <div className="log-item">
          <span className="log-icon">&#x1F37D;</span>
          <span>
            {data.meal.description}
            {data.meal.carbs != null && ` (${data.meal.carbs}g carbs)`}
          </span>
        </div>
      )}
    </div>
  );
}
