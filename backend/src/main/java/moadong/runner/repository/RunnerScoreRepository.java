package moadong.runner.repository;

import moadong.runner.entity.RunnerScore;
import org.springframework.data.domain.Pageable;
import org.springframework.data.mongodb.repository.MongoRepository;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

public interface RunnerScoreRepository extends MongoRepository<RunnerScore, String> {

    Optional<RunnerScore> findByNicknameAndDate(String nickname, LocalDate date);

    List<RunnerScore> findByDateOrderByScoreDesc(LocalDate date, Pageable pageable);
}
