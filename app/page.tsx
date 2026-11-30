import Workspace from './workspace';

export const dynamic = 'force-dynamic';

export default function Page() {
  return <Workspace liveConfigured={Boolean(process.env.OPENAI_API_KEY?.trim())} accessRequired={Boolean(process.env.LIVE_ACCESS_CODE?.trim())} />;
}
