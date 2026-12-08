import LoginForm from "./LoginForm";

export default async function Login({ searchParams }: { searchParams: Promise<{ link?: string }> }) {
  const { link } = await searchParams;
  return <LoginForm linkProblem={!!link} />;
}
