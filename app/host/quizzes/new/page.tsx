import QuizForm from "@/components/QuizForm";

export default function NewQuizPage() {
  return (
    <main className="mx-auto max-w-3xl p-4 sm:p-6">
      <h1 className="mb-6 text-2xl font-bold text-gray-900">New quiz</h1>
      <QuizForm />
    </main>
  );
}