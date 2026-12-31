package moadong.runner.entity;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.index.CompoundIndex;
import org.springframework.data.mongodb.core.mapping.Document;

import java.time.LocalDate;

@Document("runner_scores")
@CompoundIndex(name = "nickname_date_unique", def = "{'nickname': 1, 'date': 1}", unique = true)
@Getter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class RunnerScore {

    @Id
    private String id;

    private String nickname;
    private String sessionId;
    private int score;
    private LocalDate date;
}
