/** Подстановки договора для предпросмотра. Окончательный текст так же собирает accept_agreement в базе. */
export const fillAgreement = (body: string, values: { school: string; course: string; date: string; name: string }) =>
  body
    .replaceAll("{школа}", () => values.school)
    .replaceAll("{курс}", () => values.course)
    .replaceAll("{дата}", () => values.date)
    // ФИО последним, как в базе: подстановки внутри введённого имени не срабатывают.
    .replaceAll("{ФИО}", () => values.name);
