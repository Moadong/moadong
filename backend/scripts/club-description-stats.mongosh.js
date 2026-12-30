// #2661 · 승인된 읽기 전용 mongosh 세션에서 대상 DB를 선택한 후 실행한다.
(() => {
  const fields = {
    introDescription: ["$description.introDescription", 500],
    activityDescription: ["$description.activityDescription", 1000],
    idealCandidateContent: ["$description.idealCandidate.content", 700],
    benefits: ["$description.benefits", 1000],
  };

  const validParent = path => ({ $in: [{ $type: path }, ["object", "missing", "null"]] });
  const countIf = condition => ({ $sum: { $cond: [condition, 1, 0] } });

  function utf16Length(path) {
    // Java String.length()와 동일하게 보충 평면 문자는 UTF-16 두 단위로 센다.
    return {
      $add: [
        { $strLenCP: path },
        { $size: { $regexFindAll: { input: path, regex: "[\\x{10000}-\\x{10FFFF}]" } } },
      ],
    };
  }

  const lengths = { _id: 0 };
  const group = { _id: null, totalClubs: { $sum: 1 } };
  const report = { _id: 0, totalClubs: 1, overLimitClubs: 1 };
  const exceeded = [];

  for (const [key, [path, limit]] of Object.entries(fields)) {
    const parents = [validParent("$description")];
    if (key === "idealCandidateContent") parents.push(validParent("$description.idealCandidate"));

    // 누락·null·빈 문자열은 0, 잘못된 구조나 타입은 -1로 구분한다.
    lengths[key] = {
      $switch: {
        branches: [
          { case: { $not: [{ $and: parents }] }, then: -1 },
          { case: { $eq: [{ $type: path }, "string"] }, then: utf16Length(path) },
          { case: { $in: [{ $type: path }, ["missing", "null"]] }, then: 0 },
        ],
        default: -1,
      },
    };

    const length = "$" + key;
    const over = { $gt: [length, limit] };
    exceeded.push(over);
    group[key + "Written"] = countIf({ $gt: [length, 0] });
    group[key + "Max"] = { $max: length };
    group[key + "Over"] = countIf(over);
    group[key + "Invalid"] = countIf({ $lt: [length, 0] });

    const written = length + "Written";
    const overLimit = length + "Over";
    report[key] = {
      limit: { $literal: limit },
      written,
      maxUtf16: { $max: [0, length + "Max"] },
      overLimit,
      overPercent: {
        $cond: [
          { $gt: [written, 0] },
          { $round: [{ $divide: [{ $multiply: [overLimit, 100] }, written] }, 2] },
          null,
        ],
      },
      invalidType: length + "Invalid",
    };
  }
  group.overLimitClubs = countIf({ $or: exceeded });

  const rows = db.getCollection("clubs").aggregate(
    [{ $project: lengths }, { $group: group }, { $project: report }],
    { maxTimeMS: 10000, allowDiskUse: false }
  ).toArray();
  if (rows.length !== 1) throw new Error("clubs 집계 결과가 없습니다. 대상 DB와 컬렉션을 확인하세요.");
  print(JSON.stringify(rows[0]));
})();
