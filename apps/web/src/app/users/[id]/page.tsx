import Dashboard from "../../../components/dashboard";

export default async function UserProfile({
  params,
}: PageProps<"/users/[id]">) {
  const { id } = await params;
  return <Dashboard view="publicProfile" profileId={id} />;
}
