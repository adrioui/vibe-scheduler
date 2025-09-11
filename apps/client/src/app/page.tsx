import DashboardSummary from './(components)/DashboardSummary';
import TaskList from './(components)/TaskList';
import Link from 'next/link';

export default function Home() {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
      <div className="mb-8">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Dashboard</h1>
            <p className="mt-2 text-gray-600">
              Monitor your scheduled tasks and webhook executions
            </p>
          </div>
        </div>
      </div>

      <div className="space-y-8">
        <DashboardSummary />
        <TaskList />
      </div>
    </div>
  );
}

