import { redirect } from "next/navigation";
import { getSchool } from "@/lib/tenant";

export default async function SchoolRoot({ params }: PageProps<"/[school]">) {
  const { school } = await params;
  await getSchool(school); // неизвестный адрес (в т.ч. /favicon.ico) — сразу 404
  redirect(`/${school}/courses`);
}
