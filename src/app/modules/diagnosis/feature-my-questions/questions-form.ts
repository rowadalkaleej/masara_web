import { FormControl, FormGroup, FormRecord } from '@angular/forms';
import {
  PARENT_NOTE_MAX,
  ParentAnswerValue,
  QuestionAnswer,
  Questions,
} from '../data-access/parent-item-models';
import { optionalText, textOrNull } from '../ui/diagnosis-ui';
import { putter, syncRecord } from '../ui/item-forms';

export type QuestionForm = FormGroup<{
  rating: FormControl<number | null>;
  value: FormControl<number | null>;
  answer: FormControl<ParentAnswerValue['answer']>;
  note: FormControl<string>;
}>;

/** The answers are kept by the id of their item. */
export type QuestionsForm = FormGroup<{ answers: FormRecord<QuestionForm> }>;

export function questionsForm(): QuestionsForm {
  return new FormGroup({ answers: new FormRecord<QuestionForm>({}) });
}

function questionForm(): QuestionForm {
  return new FormGroup({
    rating: new FormControl<number | null>(null),
    value: new FormControl<number | null>(null),
    answer: new FormControl<ParentAnswerValue['answer']>(null),
    note: optionalText(PARENT_NOTE_MAX),
  });
}

/** Puts the questions on the form. With `keepTyped`, what was changed and is not saved yet stays. */
export function showQuestions(
  form: QuestionsForm,
  questions: Questions,
  { keepTyped }: { keepTyped: boolean },
): void {
  const { answers } = form.controls;
  const put = putter(keepTyped);
  syncRecord(
    answers,
    questions.items.map((i) => i.itemId),
    questionForm,
  );
  for (const item of questions.items) {
    const c = answers.controls[item.itemId]!.controls;
    put(c.rating, item.rating);
    put(c.value, item.value);
    put(c.answer, item.answer);
    put(c.note, item.note ?? '');
  }
}

/** Every question with its answer, also those left empty: the API takes them as one set. */
export function questionAnswers(form: QuestionsForm, questions: Questions): QuestionAnswer[] {
  const { answers } = form.getRawValue();
  return questions.items.map(({ itemId }) => {
    const answer = answers[itemId]!;
    return { itemId, ...answer, note: textOrNull(answer.note) };
  });
}
