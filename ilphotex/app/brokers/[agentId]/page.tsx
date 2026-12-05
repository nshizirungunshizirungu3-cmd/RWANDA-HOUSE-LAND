import { redirect } from "next/navigation";

type Props = {
  params: Promise<{ agentId: string }>;
};

export default async function BrokerProfileRedirect({ params }: Props) {
  const { agentId } = await params;
  redirect(`/agents/${encodeURIComponent(agentId)}`);
}
