-- AI 초안 월 사용 횟수를 한도 안에서만 증가시킨다.
-- KEYS[1]: ai-draft:count:{clubId}:{YYYY-MM}
-- ARGV[1]: 첫 증가 시 걸 TTL(초)
-- ARGV[2]: 월 한도
-- 반환: 증가 후 값. 한도에 도달했으면 증가하지 않고 cur+1을 반환해 거절을 알린다.
-- 거절된 요청이 카운터를 부풀리면 이후 grantQuota로 차감해도 한도 아래로 내려오지 않기 때문이다.
-- INCR와 조건부 EXPIRE를 한 스크립트에서 수행해 TTL 누락과 동시 요청의 한도 초과를 막는다.
local cur = tonumber(redis.call('GET', KEYS[1]) or '0')
if cur >= tonumber(ARGV[2]) then return cur + 1 end
local c = redis.call('INCR', KEYS[1])
if c == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
return c
