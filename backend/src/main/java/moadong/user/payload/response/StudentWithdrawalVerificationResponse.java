package moadong.user.payload.response;

public record StudentWithdrawalVerificationResponse(String proof, String nickname, String accountId) {
    @Override
    public String toString() {
        return "StudentWithdrawalVerificationResponse[redacted]";
    }
}
