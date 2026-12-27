package moadong.runner.repository;

import moadong.runner.entity.RunnerScore;
import org.springframework.data.mongodb.repository.MongoRepository;

public interface RunnerScoreRepository extends MongoRepository<RunnerScore, String> {
}
