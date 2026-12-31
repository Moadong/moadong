-- AI 초안 월 사용 횟수를 ARGV[1]만큼 감소시켜 그만큼 추가 부여한다.
-- KEYS[1]: ai-draft:count:{clubId}:{YYYY-MM}
-- ARGV[1]: 추가 부여할 횟수
-- 반환: 감소 후 사용 횟수. 0 미만은 0으로 클램프하고 기존 TTL은 보존한다.
local cur = tonumber(redis.call('GET', KEYS[1]) or '0')
if cur == 0 then return 0 end
local v = cur - tonumber(ARGV[1])
if v < 0 then v = 0 end
local ttl = redis.call('TTL', KEYS[1])
if ttl and ttl > 0 then redis.call('SET', KEYS[1], v, 'EX', ttl)
else redis.call('SET', KEYS[1], v) end
return v
