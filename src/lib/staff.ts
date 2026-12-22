import { CLASS_HATS, HATS, ROLES, STUDENTS, hasRole, hatAs, idsOf, roleClasses, studentsIn } from '../config/demoSchool';
import { studentProgress } from './logic';
import type { store } from '../store';
import type { RoleKey, SectionKey } from '../types';

export type Person = { key: string; name: string; title: string; rk: RoleKey; ids: number[]; secs: SectionKey[] };


/** The names of everyone who may have a row in staffRows: assigned in these classes, or filling in all of them by role. */
export function staffNames(s: typeof store, scope: string[]): Set<string> {
  return new Set([
    ...s.data.assign.filter((a) => scope.includes(a.cls)).map((a) => a.who),
    ...s.data.users.filter((u) => (['matal', 'yoetzet'] as RoleKey[]).some((r) => hasRole(u, r) && roleClasses(u, r).some((c) => scope.includes(c)))).map((u) => u.name),
  ]);
}

/** Every teacher who fills files in these classes, one row per job, with how many of their files are done; and the empty places. */
export function staffRows(s: typeof store, scope: string[]) {
  const assign = s.data.assign.filter((a) => scope.includes(a.cls));
  const male = (name: string) => s.userByName(name)?.male;
  const rk = (name: string): RoleKey => s.userByName(name)?.role ?? 'morah';
  const people: Person[] = [];
  // homeroom teachers, one row per class
  scope.forEach((c) => {
    const who = s.homeroomOf(c);
    if (who) people.push({ key: `hr-${c}`, name: who, title: `${hatAs('homeroom', male(who))} ${c}`, rk: rk(who), ids: s.listed(idsOf((x) => x.cls === c)), secs: HATS.homeroom.sections });
  });
  // one row per teacher and job, e.g. "רונית לוי · מורה למתמטיקה · הקבצה א׳ ח׳1, ח׳2"
  CLASS_HATS.filter((h) => h !== 'homeroom').forEach((hat) => {
    [...new Set(assign.filter((a) => a.hat === hat).map((a) => a.who))].forEach((w) => {
      const cls = assign.filter((a) => a.hat === hat && a.who === w).map((a) => a.cls).sort();
      const group = HATS[hat].group ? ` · ${HATS[hat].group!.label}` : '';
      people.push({ key: `${hat}-${w}`, name: w, title: `${hatAs(hat, male(w))}${group} ${cls.join(', ')}`, rk: rk(w), ids: s.listed(cls.flatMap((c) => studentsIn(c, hat))), secs: HATS[hat].sections });
    });
  });
  // the learning-disabilities coordinator fills in every class, the counsellor in her grade
  s.data.users.forEach((u) => (['matal', 'yoetzet'] as RoleKey[]).filter((r) => hasRole(u, r)).forEach((r) => {
    const cls = scope.filter((c) => roleClasses(u, r).includes(c));
    people.push({ key: `${u.tz}-${r}`, name: u.name, title: s.titleOf(u), rk: r, ids: s.listed(idsOf((x) => cls.includes(x.cls))), secs: ROLES[r].sections });
  }));
  const missing: string[] = [
    ...scope.flatMap((cls) => CLASS_HATS.filter((hat) => !s.assigned(cls, hat)).map((hat) => s.slotName(cls, hat))),
  ];
  const rows = people.map((pp) => ({
    ...pp, c: pp.ids.filter((i) => studentProgress(s.rec(i), STUDENTS[i], pp.rk, { secs: pp.secs, person: pp.name }).status === 'done').length,
  }));
  // a teacher in several rows has finished only when every row is done
  const behind = [...new Set(rows.filter((r) => r.c < r.ids.length).map((r) => r.name))];
  return { rows, missing, behind, people: new Set(rows.map((r) => r.name)).size };
}
